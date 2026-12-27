import test from "node:test";
import assert from "node:assert/strict";
import { runCases } from "../src/cases.js";
import {
  defaults,
  fieldsFromObject,
  parseFields,
  asCases,
} from "../src/ui/forms.js";

test("case runner checks values, escaped paths and expected errors without logging bodies", async () => {
  const log: string[] = [];
  let calls = 0;
  const mcp = {
    execute: async ({ method }: { method: string }) => {
      calls++;
      return method === "fail"
        ? { kind: "rpc_error", response: { error: { code: -1 } } }
        : {
            kind: "success",
            response: {
              result: { "a/b": { "~x": 42 }, text: "never-log-response" },
            },
          };
    },
  };
  const count = await runCases(
    mcp,
    [
      {
        method: "one",
        params: { private: "never-log-input" },
        expect: { equals: { "/result/a~1b/~0x": 42 } },
      },
      {
        method: "fail",
        expect: { kind: "rpc_error", equals: { "/error/code": -1 } },
      },
      {
        method: "mismatch",
        expect: { equals: { "/result/text": "never-log-expected" } },
      },
      { method: "unexpected", expect: { kind: "tool_error" } },
    ],
    (msg) => log.push(msg),
  );
  assert.equal(count, 2);
  assert.doesNotMatch(log.join(" "), /never-log/);
  assert.equal(calls, 4);
  await assert.rejects(
    () =>
      runCases(mcp, [
        { method: "one" },
        { method: "two", url: "https://example.com" },
      ]),
    /Invalid case/,
  );
  assert.equal(calls, 4);
});
test("typed fields round-trip falsy values, objects, arrays, null, enum and omitted keys", () => {
  const properties = {
    s: { type: "string", default: "" },
    flag: { type: "boolean", default: false },
    zero: { type: "integer", default: 0 },
    nil: { type: ["string", "null"], default: null },
    nothing: { type: "string" },
    arr: { type: "array", default: [0] },
    obj: { type: "object", default: { key: 0 } },
    choice: { enum: [0, "a"], default: 0 },
  };
  const obj = parseFields(properties, defaults({ properties }));
  assert.deepEqual(obj, {
    s: "",
    flag: false,
    zero: 0,
    nil: null,
    arr: [0],
    obj: { key: 0 },
    choice: 0,
  });
  assert.deepEqual(
    parseFields(properties, fieldsFromObject(properties, obj)),
    obj,
  );
  assert.throws(() => parseFields(properties, { arr: "[" }), /Invalid JSON/);
});
test("case export orders requests, omits response and strips SDK-assigned metadata", () => {
  const output = asCases([
    {
      kind: "rpc_error",
      request: {
        id: 2,
        method: "tools/call",
        params: {
          name: "fail",
          _meta: {
            progressToken: 2,
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          },
        },
      },
      error: { code: -32602 },
      response: { secret: "not-exported" },
    },
    { kind: "success", request: { id: 1, method: "ping" } },
  ]);
  assert.equal(output[0].method, "ping");
  assert.deepEqual(output[1], {
    method: "tools/call",
    params: { name: "fail" },
    expect: { kind: "rpc_error", equals: { "/error/code": -32602 } },
  });
});
