import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { demoPeer } from "../examples/demo-rpc.js";
import { asCases } from "../src/ui/forms.js";

const bin = fileURLToPath(
  new URL("../lib/bin/mcp-test-lab.js", import.meta.url),
);
const calc = JSON.stringify({ a: 24, operation: "add", b: 18 });
const credentials = {
  MCP_LAB_BEARER: "synthetic-bearer-value",
  MCP_LAB_HEADERS: '{"X-Fixture":"synthetic-header-value"}',
};
const secret = /synthetic-(?:bearer|header|query|input|private|stdio)-value/;

async function cli(
  args: string[],
  code = 0,
  { env = {}, input = "", progress = false } = {},
) {
  const child = spawn(process.execPath, [bin, ...args, "--json"], {
    timeout: 10000,
    env: {
      ...process.env,
      MCP_LAB_BEARER: "",
      MCP_LAB_HEADERS: "",
      MCP_LAB_CONFIG: fileURLToPath(
        new URL("../examples/servers.example.json", import.meta.url),
      ),
      ...env,
    },
  });
  let out = "",
    err = "";
  child.stdout.setEncoding("utf8").on("data", (s) => (out += s));
  child.stderr.setEncoding("utf8").on("data", (s) => (err += s));
  child.stdin.end(input);
  const [exit] = await once(child, "close");
  assert.doesNotMatch(out + err, secret);
  assert.equal(exit, code, out + err);
  assert.equal(out.trimEnd().split("\n").length, 1);
  if (progress) assert.match(err, /^progress \d+\/\d+\s*$/);
  else assert.equal(err, "");
  const result = JSON.parse(out);
  assert.equal(
    result.command,
    ["inspect", "call", "list", "cases"].includes(args[0]) ? args[0] : null,
  );
  assert.equal(result.ok, exit === 0);
  return result;
}

test("headless demo and stdio expose protocol, both tool pages and validated results", async () => {
  const { result } = await cli(["inspect", "--demo", "--protocol", "modern"]);
  assert.equal(result.protocol, "2026-07-28");
  assert(result.capabilities.tools);
  assert(result.handshake.includes("server/discover"));
  assert.equal(result.tools[0].inputSchema.type, "object");
  const {
    result: { tools },
  } = await cli(["list", "tools", "--stdio", "lab-stdio"]);
  assert.deepEqual(
    tools.map((t: { name: string }) => t.name),
    ["calculate", "echo", "wait", "fail"],
  );
  assert(tools[0].outputSchema);
  const answer = await cli(
    ["call", "calculate", "--stdio", "lab-stdio", "--args", "-"],
    0,
    { input: calc },
  );
  assert.equal(answer.result!.structuredContent!.value, 42);
  assert.equal(
    (await cli(["call", "calculate", "--demo", "--args", calc])).result
      .structuredContent!.value,
    42,
  );
});

test("invalid input, tool errors, JSON-RPC errors and timeouts are distinct", async () => {
  for (const [args, code, kind] of [
    [
      ["call", "calculate", "--args", '{"synthetic-input-value":'],
      2,
      "input_error",
    ],
    [["call", "echo", "--args", "[]"], 2, "input_error"],
    [
      ["call", "echo", "--args", '{"message":"x","metadata":{"count":1e999}}'],
      2,
      "input_error",
    ],
    [
      ["call", "calculate", "--args", '{"a":24,"operation":"no","b":18}'],
      2,
      "schema_error",
    ],
    [["call", "missing"], 2, "schema_error"],
    [["list", "tools", "--timeout", "0"], 2, "input_error"],
    [["inspect", "--url", "http://127.0.0.1:1/"], 2, "input_error"],
    [["call", "fail", "--args", '{"kind":"tool"}'], 1, "tool_error"],
    [["call", "fail", "--args", '{"kind":"rpc"}'], 1, "rpc_error"],
    [
      ["call", "wait", "--args", '{"seconds":2}', "--timeout", "1000"],
      1,
      "timeout",
    ],
  ] as [string[], number, string][]) {
    const res = await cli([...args, "--demo"], code);
    assert.equal(res.kind, kind);
    if (kind === "rpc_error") assert.equal(res.error!.code, -32602);
  }
  await cli(
    ["call", "wait", "--demo", "--progress", "--args", '{"seconds":1}'],
    0,
    { progress: true },
  );
});

async function local(
  t: import("node:test").TestContext,
  handler: import("node:http").RequestListener,
) {
  const http = createServer(handler);
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  t.after(() => {
    http.close();
    http.closeAllConnections();
  });
  return (
    "http://127.0.0.1:" +
    (http.address() as import("node:net").AddressInfo).port
  );
}
async function message(req: import("node:http").IncomingMessage) {
  let raw = "";
  for await (const part of req) raw += part;
  return JSON.parse(raw);
}

test("HTTP discovery is read-only, schema failures don't execute and a call is never replayed", async (t) => {
  const reply = demoPeer(),
    methods: string[] = [];
  const url = await local(t, async (req, res) => {
    if (req.method !== "POST") return res.writeHead(405).end();
    if (
      req.headers.authorization !== "Bearer " + credentials.MCP_LAB_BEARER ||
      req.headers["x-fixture"] !== "synthetic-header-value"
    )
      return res.writeHead(401).end("synthetic-private-value");
    const m = await message(req);
    methods.push(m.method);
    const result = await reply(m);
    if (m.method === "tools/list" && req.url!.startsWith("/cycle"))
      result!.result!.nextCursor = "page-2";
    if (m.method === "tools/call" && req.url!.startsWith("/forbidden"))
      return res.writeHead(403).end("synthetic-private-value");
    if (m.method === "tools/call")
      result!.result!.structuredContent![req.headers["x-fixture"]] = true;
    if (m.method === "tools/call")
      result!.result!.content!.push({
        type: "text",
        text:
          req.headers.authorization +
          " " +
          req.headers["x-fixture"] +
          " synthetic-query-value",
      });
    res
      .writeHead(result ? 200 : 202, { "Content-Type": "application/json" })
      .end(result ? JSON.stringify(result) : undefined);
  });
  const opts = { env: credentials };
  const target = [
    "--url",
    url + "/api?key=synthetic-query-value",
    "--protocol",
    "legacy",
  ];
  const auth = await cli(["inspect", ...target], 2);
  assert.equal(auth.kind, "auth_error");
  assert.equal(auth.error!.http, 401);
  assert.equal(
    (await cli(["inspect", ...target], 0, opts)).result!.tools.length,
    4,
  );
  assert.equal(
    (await cli(["list", "tools", "--url", url + "/cycle"], 1, opts)).kind,
    "transport_error",
  );
  assert.equal(
    (
      await cli(
        [
          "call",
          "calculate",
          "--args",
          '{"a":"synthetic-input-value"}',
          ...target,
        ],
        2,
        opts,
      )
    ).kind,
    "schema_error",
  );
  assert(!methods.includes("tools/call"));
  const call = ["call", "calculate", "--args", calc];
  const ok = await cli([...call, ...target], 0, opts);
  assert.equal(ok.result!.structuredContent!.value, 42);
  assert.match(ok.result!.content!.at(-1).text, /redacted/);
  assert.equal(
    (await cli([...call, "--url", url + "/forbidden"], 1, opts)).kind,
    "auth_error",
  );
  assert.equal(methods.filter((m) => m === "tools/call").length, 2);
  assert(
    !methods.some(
      (m) => m.startsWith("resources/") || m.startsWith("prompts/"),
    ),
  );
});

test("legacy SSE supports tool discovery and a single call", async (t) => {
  let stream: import("node:http").ServerResponse;
  const reply = demoPeer();
  const url = await local(t, async (req, res) => {
    if (req.method === "GET") {
      stream = res;
      res.writeHead(200, { "content-type": "text/event-stream" });
      return res.write("event: endpoint\ndata: /messages\n\n");
    }
    const result = await reply(await message(req));
    res.writeHead(202).end();
    if (result)
      stream.write("event: message\ndata: " + JSON.stringify(result) + "\n\n");
  });
  const answer = await cli([
    "call",
    "calculate",
    "--url",
    url + "/events",
    "--sse",
    "--args",
    calc,
  ]);
  assert.equal(answer.result!.structuredContent!.value, 42);
});

test("handshake timeout and connection errors are structured setup failures", async (t) => {
  const url = await local(t, (req, res) => {
    if (req.url === "/error") res.writeHead(500).end("synthetic-private-value");
  });
  for (const [path, kind] of [
    ["/hang", "timeout"],
    ["/error", "transport_error"],
  ]) {
    const r = await cli(
      [
        "inspect",
        "--url",
        url + path,
        "--protocol",
        "legacy",
        "--timeout",
        "1000",
      ],
      2,
    );
    assert.equal(r.kind, kind);
    assert.equal(r.phase, "connect");
  }
});

test("cases accepts GUI exports, summarizes expected errors, omits bodies and fails bad assertions", async (t) => {
  const { result } = await cli(["cases", "--demo"]);
  assert.equal(result.passed, 6);
  assert.equal(result.cases[3].kind, "rpc_error");
  const dir = await mkdtemp(join(tmpdir(), "lab-tests-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "suite.json");
  const data = asCases([
    {
      kind: "success",
      request: {
        id: 1,
        method: "tools/call",
        params: {
          name: "echo",
          arguments: { message: "synthetic-input-value" },
        },
      },
    },
  ]);
  const url = await local(t, async (req, res) => {
    if (req.method !== "POST") return res.writeHead(405).end();
    const result = await demoPeer()(await message(req));
    res
      .writeHead(result ? 200 : 202, { "Content-Type": "application/json" })
      .end(result ? JSON.stringify(result) : undefined);
  });
  const args = ["cases", file, "--url", url];
  await writeFile(file, JSON.stringify(data));
  assert.equal((await cli(args)).result!.passed, 1);
  data[0].expect = {
    equals: { "/result/content/0/text": "synthetic-private-value" },
  };
  await writeFile(file, JSON.stringify(data));
  const failed = await cli(args, 1);
  assert.equal(failed.kind, "assertion_failed");
  assert.equal(failed.result!.failed, 1);
  assert.deepEqual(failed.result!.cases[0].reasons, [
    "mismatch /result/content/0/text",
  ]);
  await writeFile(file, '[{"method":"tools/list"},{}]');
  assert.equal((await cli(args, 2)).kind, "input_error");
  await writeFile(file, '[{"method":"tools/call","notification":true}]');
  assert.equal((await cli(args, 2)).kind, "input_error");
});

test("other discovery commands only return the requested catalog", async () => {
  for (const [name, key] of [
    ["resources", "resources"],
    ["templates", "resourceTemplates"],
    ["prompts", "prompts"],
  ]) {
    const { result } = await cli(["list", name, "--demo"]);
    assert.deepEqual(Object.keys(result), [key]);
    assert.equal(result[key].length, 1);
  }
});

test("stdio profile secrets and subprocess stderr never reach CLI output", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "lab-stdio-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "profiles.json");
  const script = fileURLToPath(
    new URL("../lib/examples/stdio.js", import.meta.url),
  );
  const env = { FIXTURE_SECRET: "synthetic-stdio-value" };
  await writeFile(
    file,
    JSON.stringify({
      mcpServers: {
        fixture: {
          command: process.execPath,
          args: [
            "-e",
            "console.error(process.env.FIXTURE_SECRET); import(require('node:url').pathToFileURL(process.argv[1]).href)",
            script,
          ],
          env,
        },
      },
    }),
  );
  const { result } = await cli(
    ["call", "echo", "--stdio", "fixture", "--config", file, "--args", "-"],
    0,
    { input: JSON.stringify({ message: env.FIXTURE_SECRET }) },
  );
  assert.equal(result.structuredContent!.message, "[redacted]");
});

test("invalid commands always return one JSON diagnostic without echoing argv", async () => {
  const r = await cli(["synthetic-input-value", "--demo"], 2);
  assert.equal(r.command, null);
  assert.equal(r.kind, "input_error");
});

test("redaction never changes pagination, schema validation or case comparisons", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "lab-overlap-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "profiles.json"),
    suite = join(dir, "suite.json");
  const script = fileURLToPath(
    new URL("../lib/examples/stdio.js", import.meta.url),
  );
  const env = { MODE: "add", CURSOR: "page-2", SECRET: "abc" };
  await writeFile(
    file,
    JSON.stringify({
      mcpServers: {
        fixture: { command: process.execPath, args: [script], env },
      },
    }),
  );
  const target = ["--stdio", "fixture", "--config", file];
  const call = await cli(["call", "calculate", ...target, "--args", calc]);
  assert.equal(call.result!.structuredContent!.value, 42);
  const echo = await cli([
    "call",
    "echo",
    ...target,
    "--args",
    '{"message":"Bearer abc"}',
  ]);
  assert.doesNotMatch(JSON.stringify(echo), /abc/);
  const item = {
    method: "tools/call",
    params: { name: "echo", arguments: { message: "add" } },
  };
  await writeFile(
    suite,
    JSON.stringify(
      ["add", "[redacted]"].map((text) => ({
        ...item,
        expect: { equals: { "/result/content/0/text": text } },
      })),
    ),
  );
  const result = await cli(["cases", suite, ...target], 1);
  assert.deepEqual(
    result!.result!.cases.map((x: { ok: boolean }) => x.ok),
    [true, false],
  );
  assert.equal(result.kind, "assertion_failed");
});

test("overflow and invalid assertion paths fail before suite execution", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "lab-cases-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "cases.json");
  for (const raw of [
    '[{"method":"tools/call","params":{"n":1e999}}]',
    '[{"method":"tools/list","expect":{"equals":{"result":0}}}]',
  ]) {
    await writeFile(path, raw);
    assert.equal((await cli(["cases", path, "--demo"], 2)).kind, "input_error");
  }
});

test("handshake errors use JSON-RPC type, including code zero and positive codes", async (t) => {
  const url = await local(t, async (req, res) => {
    if (req.method !== "POST") return res.writeHead(405).end();
    const { id } = await message(req);
    res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        jsonrpc: "2.0",
        id,
        error: {
          code: Number(req.url!.slice(1)),
          message: "synthetic-private-value",
        },
      }),
    );
  });
  for (const code of [0, 4001]) {
    const r = await cli(
      ["inspect", "--url", url + "/" + code, "--protocol", "legacy"],
      2,
    );
    assert.equal(r.kind, "rpc_error");
    assert.equal(r.error!.code, code);
  }
});
