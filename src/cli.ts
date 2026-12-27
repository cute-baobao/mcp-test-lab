import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { Worker } from "node:worker_threads";
import {
  check,
  connectionOptions,
  Notice,
  errorCode,
  object,
  isAuthStatus,
} from "./common.js";
import { installedProfiles, loadProfiles } from "./profiles.js";
import { McpSession } from "./mcp.js";
import { demoServer } from "./demo.js";
import { parseCases, runCases } from "./cases.js";

const usage = {
  inspect: "inspect",
  list: "list tools|resources|templates|prompts",
  call: "call NAME [--args JSON | --args -]",
  cases: "cases [FILE.json]",
};
type Command = keyof typeof usage;
const help = (command: Command) =>
  [
    "mcp-test-lab " +
      usage[command] +
      " (--demo | --url URL [--sse] | --stdio NAME [--config FILE])",
    "  [--protocol auto|legacy|modern] [--timeout MS] [--json] [--progress]",
    "  --progress writes numeric progress updates to stderr.",
    "  Timeout per operation, 1000-300000 ms. HTTP credentials: MCP_LAB_BEARER or MCP_LAB_HEADERS.",
    ...(command === "cases"
      ? ["Omit FILE.json with --demo to run the built-in checks."]
      : []),
    ...(command === "call"
      ? ["Arguments default to {}. Use --args - to read JSON from stdin."]
      : []),
  ].join("\n");

function parseJSON(text: string, message: string) {
  try {
    return JSON.parse(text, (_, value) => {
      if (typeof value === "number" && !Number.isFinite(value))
        throw new RangeError("Number outside JSON transport range.");
      return value;
    });
  } catch {
    throw new Notice(message);
  }
}

async function parse(command: Command, args: string[]) {
  const {
    values: flagsInput,
    positionals: p,
    tokens,
  } = parseArgs({
    args,
    tokens: true,
    allowPositionals: true,
    options: {
      demo: { type: "boolean" },
      stdio: { type: "string" },
      url: { type: "string" },
      config: { type: "string" },
      sse: { type: "boolean" },
      protocol: { type: "string" },
      timeout: { type: "string" },
      json: { type: "boolean" },
      progress: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      ...(command === "call" ? { args: { type: "string" } } : {}),
    },
  });
  const v: Omit<typeof flagsInput, "timeout"> & {
    timeout?: number;
    data?: unknown;
    name?: string;
    input?: Record<string, unknown>;
    catalog?: string;
  } = {
    ...flagsInput,
    timeout:
      flagsInput.timeout === undefined ? undefined : Number(flagsInput.timeout),
  };
  if (v.help) return v;
  const flags = tokens.filter((t) => t.kind === "option").map((t) => t.name);
  check(new Set(flags).size === flags.length, "Do not repeat options.");
  check(
    [v.demo, v.url, v.stdio].filter((x) => x !== undefined).length === 1 &&
      (v.url || v.stdio || v.demo) &&
      (!v.sse || v.url) &&
      (v.config === undefined || (v.stdio && v.config)),
    "Choose one target: --demo, --url URL [--sse] or --stdio NAME [--config FILE].",
  );
  check(
    !v.sse || !v.protocol || v.protocol === "legacy" || v.protocol === "auto",
    "SSE requires the legacy protocol.",
  );
  if (v.timeout !== undefined) {
    check(
      /^\d+$/.test(flagsInput.timeout ?? "") &&
        +v.timeout >= 1000 &&
        +v.timeout <= 300000,
      "Timeout must be 1000-300000 ms.",
    );
  }
  if (command === "cases") {
    check(
      p.length === 1 || (v.demo && !p.length),
      "Provide one case file or use --demo.",
    );
    const raw = await readFile(
      p[0] ?? new URL("../../examples/smoke.json", import.meta.url),
      "utf8",
    );
    v.data = parseCases(parseJSON(raw, "Invalid case file JSON."));
  } else if (command === "call") {
    check(p.length === 1 && p[0].trim(), "Provide exactly one tool name.");
    v.name = p[0];
    let raw = typeof v.args === "string" ? v.args : "{}";
    if (raw === "-") {
      raw = "";
      process.stdin.setEncoding("utf8");
      for await (const chunk of process.stdin) {
        raw += chunk;
        check(Buffer.byteLength(raw) <= 1048576, "Arguments exceed 1 MiB.");
      }
    }
    v.input = parseJSON(raw, "Invalid --args JSON.");
    check(object(v.input), "Tool arguments must be a JSON object.");
  } else if (command === "list") {
    check(
      p.length === 1 &&
        ["tools", "resources", "templates", "prompts"].includes(p[0]),
      "Expected " + usage.list + ".",
    );
    v.catalog = p[0] === "templates" ? "resourceTemplates" : p[0];
  } else check(!p.length, "Expected " + usage[command] + ".");
  return v;
}

async function validate(schema: unknown, value: unknown, timeout?: number) {
  const worker = new Worker(new URL("./cli-schema.js", import.meta.url), {
    workerData: { schema, value },
    env: {},
    stdout: true,
    stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: 64 },
  });
  let timer;
  try {
    const status = await new Promise((resolve) => {
      timer = setTimeout(
        () => resolve("timeout"),
        Math.min(timeout ?? 3000, 3000),
      );
      worker.once("message", resolve);
      worker.once("error", () => resolve("unsupported"));
      worker.once("exit", () => resolve("unsupported"));
    });
    if (status === "timeout")
      throw Object.assign(new Notice("Schema validation timed out."), {
        code: "TIMEOUT",
      });
    check(
      status === "valid",
      status === "invalid"
        ? "Arguments do not match the tool inputSchema."
        : "Unsupported or invalid tool inputSchema.",
    );
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
}

type Report = {
  http?: number;
  kind: string;
  error?: { code?: number | string };
};
function outcome(report: Report) {
  if (isAuthStatus(report.http)) return "auth_error";
  if (report.kind === "error") return "transport_error";
  return report.kind;
}
function failure(
  kind: string,
  message: string,
  details: { http?: number; code?: string | number } = {},
) {
  return { ok: false, kind, error: { message, ...details } };
}
function requestError(report: Report) {
  const kind = outcome(report);
  const messages: Record<string, string> = {
    auth_error: "Check bearer credentials and scopes.",
    rpc_error: "The server returned a JSON-RPC error.",
    tool_error: "The tool returned isError.",
    timeout: "MCP request timed out.",
    input_required: "The server requires additional input.",
  };
  const message = messages[kind] ?? "MCP request failed.";
  return failure(kind, message, {
    http: report.http,
    code: report.error?.code,
  });
}

type Options = Awaited<ReturnType<typeof parse>>;
async function execute(command: Command, v: Options, peer: McpSession) {
  if (command === "cases") {
    const cases: (import("./cases.js").CaseSummary & {
      kind: string;
      http?: number;
      code?: number | string;
    })[] = [];
    const failed = await runCases(
      peer,
      v.data,
      v.json ? () => {} : (line) => console.log(peer.clean(line)),
      {
        timeout: v.timeout,
        onCase: (entry, report) => {
          cases.push({
            ...entry,
            kind: outcome(report),
            http: report.http,
            code: report.error?.code,
          });
        },
      },
    );
    const first = cases.find((c) => !c.ok);
    check(!failed || first, "Missing failure report.");
    const kind = !failed
      ? "success"
      : first?.kind === first?.expected || first?.kind === "success"
        ? "assertion_failed"
        : (first?.kind ?? "assertion_failed");
    return {
      ok: !failed,
      kind,
      result: { passed: cases.length - failed, failed, cases },
    };
  }
  const key = (v.catalog ?? "tools") as Exclude<
    keyof import("./mcp.js").Catalog,
    "warnings"
  >;
  const catalog = await peer.catalog({
    only: key,
    raw: true,
    timeout: v.timeout,
    strict: true,
  });
  if (command === "list")
    return { ok: true, kind: "success", result: { [key]: catalog[key] } };
  const { tools } = catalog;
  if (command === "inspect")
    return {
      ok: true,
      kind: "success",
      result: {
        ...peer.info,
        transport: peer.config.transport,
        handshake: peer.handshake.map((m) => m.method).filter(Boolean),
        tools,
      },
    };
  const matches = tools.filter((t) => t.name === v.name);
  if (matches.length !== 1)
    return failure(
      "schema_error",
      "Tool not found or ambiguous. Check list tools.",
    );
  try {
    await validate(matches[0].inputSchema, v.input, v.timeout);
  } catch (e) {
    if (e instanceof Notice && errorCode(e) === "TIMEOUT")
      return failure("timeout", e.message);
    return failure(
      "schema_error",
      e instanceof Notice ? e.message : "Could not validate tool arguments.",
    );
  }
  const report = await peer.execute({
    method: "tools/call",
    params: { name: v.name, arguments: v.input },
    timeout: v.timeout,
  });
  if (report.kind !== "success") return requestError(report);
  return { ok: true, kind: "success", result: report.response?.result };
}

async function withTarget(command: Command, v: Options, installed: boolean) {
  let peer,
    demo,
    phase = "input_error";
  try {
    const profiles = v.stdio
      ? installed
        ? await installedProfiles(v.config)
        : await loadProfiles(
            v.config || process.env.MCP_LAB_CONFIG || "./servers.local.json",
            { optional: !v.config },
          )
      : new Map();
    if (v.demo) {
      phase = "connect";
      demo = await demoServer();
      phase = "input_error";
    }
    const bearer = v.url && process.env.MCP_LAB_BEARER;
    const headers =
      v.url && process.env.MCP_LAB_HEADERS
        ? parseJSON(
            process.env.MCP_LAB_HEADERS,
            "Invalid MCP_LAB_HEADERS JSON.",
          )
        : {};
    check(object(headers), "MCP_LAB_HEADERS must contain an object.");
    const config = connectionOptions(
      {
        resource:
          v.url ||
          (demo &&
            demo.origin + (v.protocol === "modern" ? "/modern" : "/demo")),
        transport: v.stdio ? "stdio" : v.sse ? "sse" : "http",
        profile: v.stdio,
        protocol: v.protocol,
        auth: bearer ? "bearer" : "none",
        bearer,
        headers,
      },
      profiles,
    );
    peer = new McpSession(config, profiles.get(v.stdio));
    if (v.progress)
      peer.onProgress = ({ progress, total }) => {
        if (Number.isFinite(progress))
          console.error(
            "progress " +
              progress +
              (Number.isFinite(total) ? "/" + total : ""),
          );
      };
    phase = "connect";
    await peer.open({ timeout: v.timeout });
    phase = "execute";
    const output = await execute(command, v, peer);
    if (
      command === "cases" &&
      v.json &&
      "result" in output &&
      output.result &&
      "cases" in output.result &&
      Array.isArray(output.result.cases)
    ) {
      for (const item of output.result.cases)
        item.reasons = peer.clean(item.reasons);
    } else if (output.ok && command !== "cases" && "result" in output)
      output.result = peer.clean(output.result, { keys: true });
    return output;
  } catch (e) {
    if (phase === "input_error") throw e;
    if (e instanceof Notice && e.report && e.report.kind !== "success")
      return requestError(e.report);
    const http = phase === "connect" ? peer?.status : undefined;
    const kind = isAuthStatus(http)
      ? "auth_error"
      : errorCode(e) === "TIMEOUT"
        ? "timeout"
        : e instanceof Notice && e.rpc
          ? "rpc_error"
          : "transport_error";
    return {
      ...failure(
        kind,
        e instanceof Notice ? e.message : "MCP operation failed.",
        { http, code: errorCode(e) },
      ),
      phase,
    };
  } finally {
    await peer?.close();
    demo?.server.close();
    demo?.server.closeAllConnections();
  }
}

export async function runCli(argv: string[], { installed = true } = {}) {
  const [command, ...args] = argv as [Command, ...string[]];
  const json = args.includes("--json");
  let result;
  try {
    const v = await parse(command, args);
    if (v.help) result = { ok: true, kind: "help", result: help(command) };
    else result = await withTarget(command, v, installed);
  } catch (e) {
    result = failure(
      "input_error",
      e instanceof Notice
        ? e.message
        : errorCode(e) === "ENOENT"
          ? "Case file not found."
          : "Invalid input. See " + command + " --help.",
    );
  }
  if (!result.ok)
    process.exitCode =
      ("phase" in result && result.phase === "connect") ||
      ["input_error", "schema_error"].includes(result.kind)
        ? 2
        : 1;
  if (json) console.log(JSON.stringify({ command, ...result }));
  else if ("error" in result && result.error)
    console.error(result.kind + ": " + result.error.message);
  else if ("result" in result && result.kind === "help")
    console.log(result.result);
  else if (command !== "cases" && "result" in result)
    console.log(JSON.stringify(result.result, null, 2));
}
