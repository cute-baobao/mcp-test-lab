import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { Notice, object, isAuthStatus } from "./common.mjs";

const fields = z.record(z.string(), z.unknown());
const caseSchema = z
  .strictObject({
    name: z.string().min(1).max(150).optional(),
    method: z
      .string()
      .regex(
        /^(?!rpc\.|initialize$|notifications\/initialized$)[^\s\x00-\x1f]{1,256}$/,
      ),
    params: fields.optional(),
    notification: z.boolean().optional(),
    progress: z.boolean().optional(),
    timeout: z.number().int().min(1000).max(300000).optional(),
    expect: z
      .strictObject({
        kind: z
          .enum(["success", "rpc_error", "tool_error", "input_required"])
          .optional(),
        equals: fields
          .refine((values) =>
            Object.keys(values).every(
              (path) =>
                path === "" ||
                (path.startsWith("/") && !/~(?![01])/.test(path)),
            ),
          )
          .optional(),
      })
      .optional(),
  })
  .refine(
    (item) => !item.notification || item.method.startsWith("notifications/"),
  );
const suite = z.array(caseSchema).min(1).max(200);

function lookup(value, pointer) {
  if (!pointer) return value;
  for (const segment of pointer.slice(1).split("/")) {
    const key = segment.replaceAll("~1", "/").replaceAll("~0", "~");
    if ((!object(value) && !Array.isArray(value)) || !Object.hasOwn(value, key))
      return undefined;
    value = value[key];
  }
  return value;
}

export function parseCases(data) {
  const parsed = suite.safeParse(data);
  if (!parsed.success)
    throw new Notice(
      "Invalid case file at " +
        (parsed.error.issues[0].path.join(".") || "root"),
    );
  return parsed.data;
}

export async function runCases(
  mcp,
  data,
  log = console.log,
  { timeout, onCase } = {},
) {
  const items = parseCases(data);
  let failed = 0;
  for (const [i, item] of items.entries()) {
    const { name, expect = {}, ...request } = item;
    if (timeout !== undefined)
      request.timeout = Math.min(request.timeout ?? timeout, timeout);
    const report = await mcp.execute(request, { raw: true });
    const reasons = [];
    if (isAuthStatus(report.http)) reasons.push("authentication failed");
    else if (report.kind !== (expect.kind || "success"))
      reasons.push("got " + report.kind);
    for (const [pointer, expected] of Object.entries(expect.equals || {})) {
      if (!isDeepStrictEqual(lookup(report.response, pointer), expected))
        reasons.push("mismatch " + pointer);
    }
    if (reasons.length) failed++;
    onCase?.(
      {
        index: i + 1,
        ok: reasons.length === 0,
        expected: expect.kind || "success",
        durationMs: report.duration,
        reasons,
      },
      report,
    );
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
  log(items.length - failed + "/" + items.length + " passed");
  return failed;
}

export async function casesCli(args, { installed = false } = {}) {
  const { runCli } = await import("./cli.mjs");
  return runCli(["cases", ...args], { installed });
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  casesCli(process.argv.slice(2)).catch(() => {
    console.error("Unable to load the case runner.");
    process.exitCode = 2;
  });
