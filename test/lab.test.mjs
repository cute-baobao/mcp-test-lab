import { test } from "node:test";
import assert from "node:assert/strict";
import { demoServer } from "../demo.mjs";
import { Lab } from "../lab.mjs";
import { prepare, exchange, pair, probe, renew } from "../oauth.mjs";

async function setup(t) {
  const d = await demoServer();
  t.after(() => {
    d.server.closeAllConnections();
    d.server.close();
  });
  const p = await prepare(
    { resource: d.origin + "/mcp" },
    "http://127.0.0.1:47831/callback",
    true,
  );
  const r = await fetch(p.url, { redirect: "manual" });
  const u = new URL(r.headers.get("location"));
  assert.equal(u.searchParams.get("state"), p.state);
  const code = u.searchParams.get("code");
  const s = pair(p.config, await exchange(p, code));
  assert.equal((await exchange(p, code)).code, "invalid_grant");
  const l = new Lab();
  await l.connect(s);
  return { d, l, s };
}
test("manual mode, SDK verification, no secrets in status", async (t) => {
  const { l, s, d } = await setup(t);
  await l.action("probe");
  d.expire();
  await assert.rejects(() => l.action("probe"), /401/);
  assert.equal(l.session.generation, 0);
  await l.action("refresh");
  assert.equal((await renew(s)).code, "invalid_grant");
  for (const k of [s.at, s.rt, l.session.at, l.session.rt])
    assert(!JSON.stringify(l.view()).includes(k));
});
for (const action of ["race", "replay", "chain"])
  test(action, async (t) => {
    const { l } = await setup(t);
    await assert.rejects(() => l.action(action), /确认/);
    await l.action(action, { confirm: true, count: 10 });
    assert.equal(l.session.generation, action === "chain" ? 10 : 2);
    assert.equal(await probe(l.session), 200);
  });
test("401 recovery retries once", async (t) => {
  const { l, d } = await setup(t);
  l.policy({ mode: "reactive", lead: 10, interval: 5 });
  d.expire();
  l.next = 1;
  await l.tick();
  assert.equal(l.session.generation, 1);
  assert(l.logs.some((e) => e.message.includes("401")));
});
test("preemptive renewal is serialized", async (t) => {
  const { l } = await setup(t);
  l.policy({ mode: "early", lead: 10, interval: 5 });
  assert.equal(l.next, l.session.expires - 10000);
  l.next = 1;
  await Promise.all([l.tick(), l.tick(), l.tick()]);
  assert.equal(l.session.generation, 1);
  assert(l.next > Date.now());
});
test("invalid grant pauses scheduling without a retry loop", async (t) => {
  const { l, s } = await setup(t);
  await renew(s);
  l.policy({ mode: "early", lead: 10, interval: 5 });
  l.next = 1;
  await assert.rejects(() => l.tick(), /invalid_grant/);
  assert.equal(l.mode, "manual");
  assert.equal(l.next, 0);
});
test("saves an active session, restores the latest rotation, and only deletes on request", async (t) => {
  const { s } = await setup(t);
  let stored;
  const vault = {
    setPassword: (v) => (stored = v),
    getPassword: () => stored,
    deleteCredential: () => (stored = null),
  };
  const l = new Lab(vault);
  await l.connect(
    {
      ...s,
      demo: false,
      resource: "https://example.org/mcp",
      token: "https://example.org/oauth/token",
    },
    false,
  );
  assert.equal(stored, undefined);
  await l.enablePersistence();
  assert.equal(l.view().persist, true);
  await l.accept(await renew(s));
  const b = new Lab(vault);
  await b.restore();
  assert.equal(b.session.rt, l.session.rt);
  await b.disconnect();
  assert.equal(b.session, null);
  await b.restore();
  assert.equal(b.session.rt, l.session.rt);
  await b.disconnect({ forget: true });
  assert.equal(stored, null);
});

test("a failed vault write keeps the active session available for retry", async (t) => {
  const { l, s } = await setup(t);
  await l.disconnect();
  l.vault = {
    setPassword: () => {
      throw Error("denied");
    },
  };
  await assert.rejects(
    l.connect({ ...s, demo: false }, true),
    /钥匙串写入失败/,
  );
  assert.equal(l.view().persist, false);
  assert(l.session);
});
