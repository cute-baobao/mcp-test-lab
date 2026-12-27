import test from "node:test";
import assert from "node:assert/strict";
import { demoServer } from "../src/demo.js";
import { McpSession, expandTemplate } from "../src/mcp.js";
import { loadProfiles } from "../src/profiles.js";
import { connectionOptions, endpoint } from "../src/common.js";

export async function demo(t: import("node:test").TestContext, path = "/demo") {
  const d = await demoServer();
  t.after(() => {
    d.server!.closeAllConnections();
    d.server!.close();
  });
  const mcp = new McpSession({ resource: d.origin + path, transport: "http" });
  t.after(() => mcp.close());
  await mcp.open();
  return mcp;
}

const calculate = {
  method: "tools/call",
  params: { name: "calculate", arguments: { a: 24, b: 18, operation: "add" } },
};
for (const [path, era] of [
  ["/demo", "legacy"],
  ["/modern", "modern"],
]) {
  test(
    "discover " + era + " and paginate lists, preserving wire request/response",
    async (t) => {
      const m = await demo(t, path);
      assert.equal(m.info!.era, era);
      const c = await m.catalog();
      assert.deepEqual(c.warnings, []);
      assert.deepEqual(
        c.tools.map((x) => x.name),
        ["calculate", "echo", "wait", "fail"],
      );
      assert.deepEqual(c.resourceTemplates[0].variables, ["name"]);
      assert.equal(c.resources[0].uri, "lab://guide");
      assert.equal(c.prompts[0].name, "summarize");
      const result = await m.execute(calculate);
      assert.equal(result.kind, "success", JSON.stringify(result));
      assert.equal(result.request!.method, "tools/call");
      assert.equal(result.http, 200);
      assert.equal(result.response!.id, result.request!.id);
      assert.equal(result.response!.result!.structuredContent!.value, 42);
      if (era === "modern")
        assert.equal(
          result.request!.params!._meta![
            "io.modelcontextprotocol/protocolVersion"
          ],
          "2026-07-28",
        );
    },
  );
}
test("handles protocol and tool errors, prompts, templates, completion and notifications", async (t) => {
  const m = await demo(t);
  const call = (method: string, params = {}) => m.execute({ method, params });
  assert.equal(
    (await call("tools/call", { name: "fail", arguments: { kind: "tool" } }))
      .kind,
    "tool_error",
  );
  const invalid = await call("unknown");
  assert.equal(invalid.kind, "rpc_error");
  assert.equal(invalid.error!.code, -32601);
  const uri = expandTemplate("lab://greetings/{name}", { name: "小王 & Sam" });
  assert.equal(
    (await call("resources/read", { uri })).response!.result!.contents![0].text,
    "Hello, 小王 & Sam!",
  );
  assert.equal(
    (
      await call("prompts/get", {
        name: "summarize",
        arguments: { text: "Test" },
      })
    ).response!.result!.messages![0].role,
    "user",
  );
  assert.deepEqual(
    (
      await call("completion/complete", {
        ref: { type: "ref/prompt", name: "summarize" },
        argument: { name: "language", value: "C" },
      })
    ).response!.result!.completion!.values,
    ["Chinese"],
  );
  assert.equal((await call("resources/subscribe", { uri })).kind, "success");
  assert.equal(m.events[0].method, "notifications/resources/updated");
  assert.equal((await call("resources/unsubscribe", { uri })).kind, "success");
  assert.equal(
    (await call("logging/setLevel", { level: "info" })).kind,
    "success",
  );
  assert.equal((await call("ping")).kind, "success");
  await assert.rejects(call("tools/call", []), /object/);
});
test("cancellation and timeout do not break the session or leak a late response", async (t) => {
  const m = await demo(t);
  const wait = {
    method: "tools/call",
    params: { name: "wait", arguments: { seconds: 3 } },
  };
  const run = m.execute(wait);
  await assert.rejects(m.execute(calculate), /in progress/);
  await new Promise((resolve) => setTimeout(resolve, 150));
  m.cancel();
  assert.equal((await run).kind, "cancelled");
  assert(m.events.some((e) => e.method === "notifications/progress"));
  assert.equal((await m.execute({ ...wait, timeout: 1000 })).kind, "timeout");
  assert.equal((await m.execute(calculate)).kind, "success");
});
test("stdio starts only the reviewed profile; repeated calls use one child", async (t) => {
  const profiles = await loadProfiles("./examples/servers.example.json");
  assert.throws(
    () => connectionOptions({ transport: "stdio", profile: "other" }, profiles),
    /Unknown/,
  );
  const config = connectionOptions(
    { transport: "stdio", profile: "lab-stdio", command: "not-used" },
    profiles,
  );
  const m = new McpSession(config, profiles.get(config.resource));
  t.after(() => m.close());
  await m.open();
  assert("pid" in m.channel);
  const child = m.channel.pid;
  assert(child);
  assert.equal((await m.catalog()).tools.length, 4);
  assert.equal(
    (await m.execute(calculate)).response!.result!.structuredContent!.value,
    42,
  );
  assert.equal(m.channel.pid, child);
});
test("connection boundaries and header validation", () => {
  for (const bad of [
    "file:///x",
    "http://remote.example/mcp",
    "https://usr@host",
    "https://example.org/mcp?secret=value",
    "https://example.org/#bad",
  ])
    assert.throws(() => endpoint(bad));
  for (const resource of [
    "http://[::1]:9090",
    "http://localhost:3124/path",
    "https://example.com/custom/path/",
  ])
    assert.equal(
      connectionOptions({ resource }).resource,
      new URL(resource).href,
    );
  for (const headers of [
    { Host: "fake" },
    { "Mcp-Session-Id": "x" },
    { Authorization: "x" },
    { Bad: "x\ny" },
    { bad: 42 },
  ])
    assert.throws(() =>
      connectionOptions({ resource: "https://example.org", headers }),
    );
});
