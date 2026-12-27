import assert from "node:assert/strict";
import test from "node:test";
import { startLab } from "../src/server.js";
import { demoServer } from "../src/demo.js";
import { loadProfiles } from "../src/profiles.js";

async function setup(t: import("node:test").TestContext) {
  const profiles = await loadProfiles("examples/servers.example.json");
  const app = await startLab({ profiles });
  t.after(() => app.close());
  const headers = {
    "X-MCP-Lab": "1",
    "Content-Type": "application/json",
    Origin: app.base,
  };
  const post = (body: unknown, override = {}) =>
    fetch(app.base + "/api/action", {
      method: "POST",
      headers: { ...headers, ...override },
      body: JSON.stringify(body),
    });
  const state = async () =>
    (await fetch(app.base + "/api/state", { headers })).json();
  const act = async (body: unknown) => {
    const r = await post(body);
    const result = await r.json();
    assert.equal(r.status, 200, result.error);
    return result;
  };
  return { ...app, headers, post, state, act };
}
test("local API rejects foreign origins, invalid bodies, stale connection IDs and browser-provided commands", async (t) => {
  const { base, post, act, state } = await setup(t);
  assert.equal((await fetch(base + "/api/state")).status, 403);
  assert.equal(
    (
      await post(
        { action: "connect", demo: true },
        { Origin: "https://example.org" },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await post(
        { action: "connect", demo: true },
        { "Content-Type": "text/plain" },
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await post({
        action: "connect",
        transport: "stdio",
        command: "not-allowed",
      })
    ).status,
    400,
  );
  assert.equal(
    (await post({ action: "connect", data: "x".repeat(1024 * 1024) })).status,
    413,
  );
  assert.equal((await fetch(base + "/package.json")).status, 404);
  assert.equal((await state()).session, null);
  const { connectionId } = await act({ action: "connect", demo: true });
  const next = await act({ action: "reconnect", connectionId });
  assert.notEqual(next.connectionId, connectionId);
  const old = await post({ action: "request", connectionId, method: "ping" });
  assert.equal(old.status, 400);
  assert.equal((await state()).online, true);
});
test("query credentials, bearer and custom headers never appear in state or echoed text", async (t) => {
  const { act, state } = await setup(t);
  const peer = await demoServer();
  t.after(() => {
    peer.server.closeAllConnections();
    peer.server.close();
  });
  const options = {
    action: "connect",
    resource: peer.origin + "/demo?key=test-url-secret",
    auth: "bearer",
    bearer: "test-bearer-secret",
    headers: { "X-API-Key": "test-header-secret" },
  };
  const connected = await act(options);
  assert.equal(connected.session.resource, peer.origin + "/demo?…");
  const { connectionId } = connected;
  const catalog = await act({ action: "catalog", connectionId });
  const response = await act({
    action: "request",
    connectionId,
    method: "tools/call",
    params: {
      name: "echo",
      arguments: {
        message:
          "中文测试 test-header-secret test-url-secret test-bearer-secret",
      },
    },
  });
  assert.equal(response.report.kind, "success");
  assert.match(
    response.report.response.result.content[0].text,
    /中文测试 \[redacted\]/,
  );
  assert.doesNotMatch(
    JSON.stringify([connected, catalog, response, await state()]),
    /test-(url|bearer|header)-secret/,
  );
  await act({ action: "disconnect", connectionId });
  assert.equal((await state()).session, null);
});
test("OAuth callback checks state, refresh updates the live transport, and tool history is absent from status", async (t) => {
  const { act, base, state } = await setup(t);
  const start = await act({ action: "connect", demo: true, auth: "oauth" });
  const wrong = await fetch(base + "/callback?state=wrong");
  assert.equal(wrong.status, 400);
  assert.equal((await state()).pending, true);
  const auth = await fetch(start.url, { redirect: "manual" });
  const url = auth.headers.get("location")!;
  const callback = await fetch(url, { redirect: "manual" });
  assert.equal(callback.status, 303);
  assert.equal((await fetch(url)).status, 400);
  const before = await state();
  assert.equal(before.session.auth, "oauth");
  const { connectionId } = before;
  const after = await act({ action: "refresh", connectionId });
  assert.notEqual(after.session.access, before.session.access);
  const run = await act({
    action: "request",
    connectionId,
    method: "tools/call",
    params: { name: "echo", arguments: { message: "transient-payload" } },
  });
  assert.equal(run.report.kind, "success");
  assert(!JSON.stringify(await state()).includes("transient-payload"));
});
test("notification and cancelled request have independent results and no implicit retries", async (t) => {
  const { act, state } = await setup(t);
  const { connectionId } = await act({ action: "connect", demo: true });
  const notification = await act({
    action: "request",
    connectionId,
    method: "notifications/test",
    notification: true,
  });
  assert.equal(notification.report.kind, "success");
  assert(!("id" in notification.report.request));
  const pending = act({
    action: "request",
    connectionId,
    method: "tools/call",
    params: { name: "wait", arguments: { seconds: 5 } },
  });
  for (let i = 0; i < 50 && !(await state()).progress; i++)
    await new Promise((r) => setTimeout(r, 25));
  assert.equal((await state()).progress.total, 5);
  await act({ action: "cancelRequest", connectionId });
  assert.equal((await pending).report.kind, "cancelled");
  const end = await state();
  assert.equal(end.cancellable, false);
  assert(!end.progress);
  assert.equal(
    end.events.filter(
      (e: { method: string }) => e.method === "notifications/progress",
    ).length,
    1,
  );
});
