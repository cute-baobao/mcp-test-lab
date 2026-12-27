import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { z } from "zod";
import {
  createMcpHandler,
  McpServer,
  WebStandardStreamableHTTPServerTransport,
} from "@modelcontextprotocol/server";
import { McpSession } from "../src/mcp.js";
import { connectionOptions } from "../src/common.js";
import { demoPeer } from "../examples/demo-rpc.js";

async function serve(
  t: import("node:test").TestContext,
  handler: import("node:http").RequestListener,
) {
  const http = createServer(async (req, res) => {
    try {
      await handler(req, res);
    } catch (e) {
      res.writeHead(500);
      res.end();
      throw e;
    }
  });
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    http.closeAllConnections();
    http.close();
  });
  return (
    "http://127.0.0.1:" +
    (http.address() as import("node:net").AddressInfo).port
  );
}
async function read(req: import("node:http").IncomingMessage) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function sdkServer(onCall: () => void) {
  const server = new McpServer({ name: "sdk-fixture", version: "1.0.0" });
  server.registerTool(
    "triple",
    { inputSchema: z.object({ n: z.number() }) },
    async ({ n }) => {
      onCall();
      return { content: [{ type: "text", text: String(n * 3) }] };
    },
  );
  return server;
}

async function mount(
  handler: (req: Request) => Promise<Response>,
  req: import("node:http").IncomingMessage,
  res: import("node:http").ServerResponse,
) {
  const request = new Request("http://" + req.headers.host + req.url, {
    method: req.method,
    headers: req.headers as HeadersInit,
    body: req.method === "POST" ? await read(req) : undefined,
  });
  const response = await handler(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (response.body)
    Readable.fromWeb(
      response.body as import("node:stream/web").ReadableStream<Uint8Array>,
    ).pipe(res);
  else res.end();
}

for (const protocol of ["legacy", "auto"])
  test(
    "official MCP server, " + protocol + " negotiation and session cleanup",
    async (t) => {
      const heads: import("node:http").IncomingHttpHeaders[] = [];
      let calls = 0;
      const build = () => sdkServer(() => calls++);
      const sessionful = protocol === "legacy";
      const channel = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: () => "session-for-test",
        enableJsonResponse: true,
      });
      let handler: (req: Request) => Promise<Response>;
      if (sessionful) {
        const server = build();
        await server.connect(channel);
        t.after(() => server.close());
        handler = (req) => channel.handleRequest(req);
      } else {
        const app = createMcpHandler(build, { legacy: "reject" });
        handler = (req) => app.fetch(req);
      }
      const base = await serve(t, async (req, res) => {
        heads.push({ method: req.method, ...req.headers });
        if (req.method === "GET") {
          res.writeHead(405);
          return res.end();
        }
        await mount(handler, req, res);
      });
      const m = new McpSession(
        connectionOptions({
          resource: base + "/custom/route",
          protocol,
          auth: "bearer",
          bearer: "fixture-bearer",
          headers: { "X-API-Key": "fixture-api-key" },
        }),
      );
      t.after(() => m.close());
      await m.open();
      assert.equal(m.info!.era, sessionful ? "legacy" : "modern");
      assert.equal(m.info!.server!.name, "sdk-fixture");
      const catalog = await m.catalog();
      assert.deepEqual(catalog.warnings, []);
      assert.deepEqual(
        catalog.tools.map((x) => x.name),
        ["triple"],
      );
      assert.equal(calls, 0, "discovery must never call tools");
      const report = await m.execute({
        method: "tools/call",
        params: { name: "triple", arguments: { n: 7 } },
      });
      assert.equal(report.kind, "success", JSON.stringify(report));
      assert.equal(report.response!.result!.content![0].text, "21");
      assert.equal(calls, 1);
      await m.close();
      assert(
        heads.every(
          (h) =>
            h.authorization === "Bearer fixture-bearer" &&
            h["x-api-key"] === "fixture-api-key",
        ),
      );
      if (sessionful) {
        assert.equal(heads.at(-1)?.method, "DELETE");
        assert(
          heads
            .slice(1)
            .every((h) => h["mcp-session-id"] === "session-for-test"),
        );
      } else assert(heads.every((h) => !h["mcp-session-id"]));
      assert.doesNotMatch(
        JSON.stringify([catalog, report, m.info, m.events, m.handshake]),
        /fixture-bearer|fixture-api-key|session-for-test/,
      );
    },
  );

test("legacy SSE receives endpoint and messages, and uses the same auth for POST and GET", async (t) => {
  const reply = demoPeer();
  let stream: import("node:http").ServerResponse;
  const received: Record<string, unknown>[] = [];
  const base = await serve(t, async (req, res) => {
    received.push({
      url: req.url,
      method: req.method,
      auth: req.headers.authorization,
      header: req.headers["x-client"],
    });
    if (req.method === "GET" && req.url === "/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      stream = res;
      return res.write("event: endpoint\ndata: /messages?id=example\n\n");
    }
    const message = JSON.parse(await read(req));
    const result = await reply(message);
    res.writeHead(202);
    res.end();
    if (result)
      stream.write("event: message\ndata: " + JSON.stringify(result) + "\n\n");
  });
  const m = new McpSession(
    connectionOptions({
      resource: base + "/events",
      transport: "sse",
      auth: "bearer",
      bearer: "sse-test",
      headers: { "X-Client": "tester" },
    }),
  );
  t.after(() => m.close());
  await m.open();
  assert.equal((await m.catalog()).tools.length, 4);
  const report = await m.execute({
    method: "tools/call",
    params: { name: "echo", arguments: { message: "SSE ok" } },
  });
  assert.equal(report.response!.result!.content![0].text, "SSE ok");
  assert.equal(report.http, 202);
  assert(
    received.every(
      (h) => h.auth === "Bearer sse-test" && h.header === "tester",
    ),
  );
  assert(received.slice(1).every((h) => h.url === "/messages?id=example"));
});

test("never follows a redirect with credentials, and distills HTTP failures", async (t) => {
  let redirected = 0;
  const base = await serve(t, (req, res) => {
    if (req.url === "/redirect") {
      res.writeHead(307, { location: "/destination" });
      return res.end();
    }
    if (req.url === "/destination") redirected++;
    res.writeHead(401);
    res.end("secret from error page");
  });
  for (const path of ["/redirect", "/auth"]) {
    const m = new McpSession(
      connectionOptions({
        resource: base + path,
        auth: "bearer",
        bearer: "fake-token",
      }),
    );
    await assert.rejects(
      () => m.open(),
      (e) => {
        assert(e instanceof Error);
        assert.doesNotMatch(e.message, /secret|fake-token/);
        if (path === "/auth") assert.match(e.message, /401/);
        return true;
      },
    );
  }
  assert.equal(redirected, 0);
});

test("the server receives a cancellation notification for the exact legacy request", async (t) => {
  const peer = demoPeer();
  let waitingId;
  const cancelled: (string | number)[] = [];
  const base = await serve(t, async (req, res) => {
    if (req.method !== "POST") {
      res.writeHead(405);
      res.end();
      return;
    }
    const body = JSON.parse(await read(req));
    if (body.method === "long/request") {
      waitingId = body.id;
      return;
    }
    if (body.method === "notifications/cancelled")
      cancelled.push(body.params!.requestId);
    const result = await peer(body);
    res.writeHead(result ? 200 : 202, { "content-type": "application/json" });
    res.end(result ? JSON.stringify(result) : undefined);
  });
  const m = new McpSession(
    connectionOptions({ resource: base, protocol: "legacy" }),
  );
  t.after(() => m.close());
  await m.open();
  const pending = m.execute({ method: "long/request" });
  for (let i = 0; i < 100 && waitingId === undefined; i++)
    await new Promise((r) => setTimeout(r, 10));
  assert.notEqual(waitingId, undefined);
  m.cancel();
  assert.equal((await pending).kind, "cancelled");
  for (let i = 0; i < 100 && !cancelled.length; i++)
    await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(cancelled, [waitingId]);
});

test("legacy HTTP 400 preserves the matching JSON-RPC error and redacts an echoed credential", async (t) => {
  const reply = demoPeer();
  const base = await serve(t, async (req, res) => {
    if (req.method !== "POST") {
      res.writeHead(405);
      res.end();
      return;
    }
    const message = JSON.parse(await read(req));
    const result = await reply(message);
    if (result?.error)
      result.error!.data = { detail: req.headers.authorization };
    res.writeHead(result?.error ? 400 : result ? 200 : 202, {
      "content-type": "application/json",
    });
    res.end(result ? JSON.stringify(result) : undefined);
  });
  const m = new McpSession(
    connectionOptions({
      resource: base,
      protocol: "legacy",
      auth: "bearer",
      bearer: "fixture-secret",
    }),
  );
  t.after(() => m.close());
  await m.open();
  const result = await m.execute({
    method: "tools/call",
    params: { name: "missing" },
  });
  assert.equal(result.http, 400);
  assert.equal(result.kind, "rpc_error");
  assert.equal(result.response!.error!.code, -32602);
  assert.doesNotMatch(JSON.stringify(result), /fixture-secret/);
});
test("bad template listing and repeated cursors cannot block other catalogs", async (t) => {
  const reply = demoPeer();
  const base = await serve(t, async (req, res) => {
    if (req.method !== "POST") {
      res.writeHead(405);
      res.end();
      return;
    }
    const message = JSON.parse(await read(req));
    const result = await reply(message);
    if (message.method === "tools/list") result!.result!.nextCursor = "page-2";
    if (message.method === "resources/templates/list") result!.result = {};
    res.writeHead(result ? 200 : 202, { "content-type": "application/json" });
    res.end(result ? JSON.stringify(result) : undefined);
  });
  const m = new McpSession(connectionOptions({ resource: base }));
  t.after(() => m.close());
  await m.open();
  const { tools, resources, prompts, warnings } = await m.catalog();
  assert.equal(tools.length, 4);
  assert.equal(resources.length, 1);
  assert.equal(prompts.length, 1);
  assert.deepEqual(
    warnings.map((x) => x.method),
    ["tools/list", "resources/templates/list"],
  );
});
