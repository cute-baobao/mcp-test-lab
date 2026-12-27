import { test } from "node:test";
import assert from "node:assert/strict";
import { Lab } from "../src/lab.js";
import { due, day } from "../src/daily.js";
const session = {
  issuer: "https://example.org",
  demo: false,
  auth: "oauth" as const,
  transport: "http" as const,
  protocol: "auto" as const,
  rtExpires: null,
  resource: "https://example.org/mcp",
  token: "https://example.org/oauth/token",
  client: "test",
  at: "private-at",
  rt: "private-rt",
  generation: 0,
  scope: "list",
  issued: 0,
  expires: 300000,
};
const policy = { mode: "daily", lead: 15, interval: 10, dailyTime: "09:00" };
async function fixture(t: import("node:test").TestContext) {
  let now = new Date(2026, 11, 23, 8, 59).getTime();
  t.mock.method(Date, "now", () => now);
  let data: Record<string, unknown>, secret: string;
  const calls: string[] = [];
  const store = {
    read: () => structuredClone(data),
    write: (v: Record<string, unknown>) => {
      data = structuredClone(v);
    },
  };
  const vault = {
    getPassword: () => secret,
    setPassword: (s: string) => {
      secret = s;
    },
  };
  const api: Lab["api"] = {
    renew: async (s) => {
      calls.push("refresh");
      return {
        status: 200,
        data: {
          access_token: s.at + "x",
          refresh_token: s.rt + "x",
          expires_in: 300,
        },
      };
    },
    probe: async (s) => {
      calls.push(s.at);
      return 200;
    },
  };
  const make = () => new Lab(vault, api, store);
  const l = make();
  await l.connect(session, true);
  l.policy(policy);
  return {
    l,
    api,
    make,
    store,
    calls,
    advance: (minutes: number) => {
      now += minutes * 60000;
    },
  };
}
test("daily once, refresh before list, no duplicates after restart, no tokens on disk", async (t) => {
  const { l, advance, calls, make, store } = await fixture(t);
  await l.tick();
  assert.deepEqual(calls, []);
  advance(2);
  await Promise.all([l.tick(), l.tick()]);
  assert.deepEqual(calls, ["refresh", "private-atx"]);
  assert(!JSON.stringify(store.read()).includes("private-"));
  const b = make();
  await b.resume();
  await b.tick();
  assert.equal(calls.length, 2);
  advance(24 * 60);
  await b.tick();
  assert.deepEqual(calls.slice(2), ["refresh", "private-atxx"]);
  assert.equal(b.history.length, 2);
});
test("missing multiple days catches up only once; switching off prevents resume", async (t) => {
  const { make, advance, calls } = await fixture(t);
  advance(3 * 1440 + 30);
  const b = make();
  await b.resume();
  await b.tick();
  await b.tick();
  assert.equal(calls.length, 2);
  b.policy({ ...policy, mode: "manual" });
  const c = make();
  await c.resume();
  assert.equal(c.session, null);
});
test("refresh failure skips list; tomorrow still runs; list failure is independent", async (t) => {
  const { l, advance, calls, api } = await fixture(t);
  const renew = api.renew;
  api.renew = async () => ({ status: 400, code: "invalid_grant" });
  advance(1);
  await l.tick();
  await l.tick();
  assert.deepEqual(calls, []);
  assert.equal(l.history[0].refresh, "失败");
  assert.equal(l.history[0].list, "未执行");
  api.renew = renew;
  api.probe = async () => 401;
  advance(1440);
  await l.tick();
  assert.equal(l.history[0].refresh, "通过");
  assert.equal(l.history[0].list, "失败");
  assert.equal(l.history.length, 2);
});
test("manual inspection counts for today, even after changing time", async (t) => {
  const { l, calls, advance } = await fixture(t);
  await l.action("dailyCheck");
  l.policy({ ...policy, dailyTime: "10:00" });
  advance(80);
  await l.tick();
  assert.equal(calls.length, 2);
  assert.equal(day(l.next), "2026-12-24");
  assert.throws(() => due("25:12", Date.now()));
});
