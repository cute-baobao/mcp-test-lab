import { readFile } from "node:fs/promises";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { check, connectionOptions, Notice, object, safe } from "./common.mjs";
import { installedProfiles, loadProfiles } from "./profiles.mjs";
import { McpSession } from "./mcp.mjs";
import { demoServer } from "./demo.mjs";

const fields = z.record(z.string(), z.unknown());
const caseSchema = z.strictObject({
  name: z.string().min(1).max(150).optional(),
  method: z.string().min(1).max(256),
  params: fields.optional(),
  notification: z.boolean().optional(),
  progress: z.boolean().optional(),
  timeout: z.number().int().min(1000).max(300000).optional(),
  expect: z
    .strictObject({
      kind: z
        .enum(["success", "rpc_error", "tool_error", "input_required"])
        .optional(),
      equals: fields.optional(),
    })
    .optional(),
});
const suite = z.array(caseSchema).min(1).max(200);

function lookup(value, pointer) {
  if (!pointer) return value;
  if (!pointer.startsWith("/") || /~(?![01])/.test(pointer)) return undefined;
  for (const segment of pointer.slice(1).split("/")) {
    const key = segment.replaceAll("~1", "/").replaceAll("~0", "~");
    if ((!object(value) && !Array.isArray(value)) || !Object.hasOwn(value, key))
      return undefined;
    value = value[key];
  }
  return value;
}

export async function runCases(mcp, data, log = console.log) {
  const parsed = suite.safeParse(data);
  if (!parsed.success)
    throw new Notice(
      "Invalid case file at " +
        (parsed.error.issues[0].path.join(".") || "root"),
    );
  let failed = 0;
  for (const [i, item] of parsed.data.entries()) {
    const { name, expect = {}, ...request } = item;
    const report = await mcp.execute(request);
    const reasons = [];
    if (report.kind !== (expect.kind || "success"))
      reasons.push("got " + report.kind);
    for (const [pointer, expected] of Object.entries(expect.equals || {})) {
      if (!isDeepStrictEqual(lookup(report.response, pointer), expected))
        reasons.push("mismatch " + pointer);
    }
    if (reasons.length) failed++;
    // Never print argument or result values in CI logs.
    const label = JSON.stringify(name || item.method);
    log(
      [
        reasons.length ? "FAIL" : "PASS",
        i + 1,
        label,
        report.duration + " ms",
        ...reasons.map((x) => JSON.stringify(x)),
      ].join(" "),
    );
  }
  log(parsed.data.length - failed + "/" + parsed.data.length + " passed");
  return failed;
}

export async function casesCli(args, { installed = false } = {}) {
  const command = installed ? "mcp-test-lab cases" : "npm run cases --";
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      demo: { type: "boolean" },
      config: { type: "string" },
      url: { type: "string" },
      stdio: { type: "string" },
      sse: { type: "boolean" },
      protocol: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(
      command +
        " [FILE.json] (--demo | --url URL [--sse] | --stdio NAME [--config FILE]) [--protocol auto|legacy|modern]\n" +
        "Omit FILE.json with --demo to run the built-in checks.",
    );
    return;
  }
  check(
    (positionals.length === 1 || (values.demo && !positionals.length)) &&
      (values.config === undefined || (values.stdio && values.config)) &&
      [values.demo, values.url, values.stdio].filter(Boolean).length === 1 &&
      (!values.sse || values.url),
    "Specify one case file and one target. See " + command + " --help",
  );
  const raw = await readFile(
    positionals[0] ?? new URL("./examples/smoke.json", import.meta.url),
    "utf8",
  );
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Notice("Invalid case file JSON.");
  }
  check(
    suite.safeParse(data).success,
    "Invalid case file. See examples/smoke.json.",
  );
  let peer, demo;
  try {
    const profiles = values.stdio
      ? installed
        ? await installedProfiles(values.config)
        : await loadProfiles(
            values.config ||
              process.env.MCP_LAB_CONFIG ||
              "./servers.local.json",
            { optional: !values.config },
          )
      : new Map();
    if (values.demo) demo = await demoServer();
    let headers = {};
    if (values.url && process.env.MCP_LAB_HEADERS) {
      try {
        headers = JSON.parse(process.env.MCP_LAB_HEADERS);
      } catch {
        throw new Notice("Invalid MCP_LAB_HEADERS JSON.");
      }
    }
    const bearer = values.url && process.env.MCP_LAB_BEARER;
    const config = connectionOptions(
      {
        resource:
          values.url ||
          demo?.origin + (values.protocol === "modern" ? "/modern" : "/demo"),
        transport: values.stdio ? "stdio" : values.sse ? "sse" : "http",
        profile: values.stdio,
        protocol: values.protocol,
        auth: bearer ? "bearer" : "none",
        bearer,
        headers,
      },
      profiles,
    );
    peer = new McpSession(config, profiles.get(values.stdio));
    await peer.open();
    if (await runCases(peer, data)) process.exitCode = 1;
  } finally {
    await peer?.close();
    demo?.server.close();
    demo?.server.closeAllConnections();
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  casesCli(process.argv.slice(2)).catch((e) => {
    console.error(
      e.code === "ENOENT" ? "Case file or local command not found." : safe(e),
    );
    process.exitCode = 2;
  });
