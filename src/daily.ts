import { mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { dirname } from "node:path";
import { check, fp } from "./common.js";

export function day(ms: number) {
  const d = new Date(ms);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function due(
  time: string,
  now: number,
  last: string | null = null,
  catchUp = false,
) {
  check(/^([01]\d|2[0-3]):[0-5]\d$/.test(time), "请选择有效的本地时间");
  const [h, m] = time.split(":").map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (last === day(now) || (!catchUp && d.getTime() < now)) {
    d.setDate(d.getDate() + 1);
    d.setHours(h, m, 0, 0);
  }
  return d.getTime();
}

// Separate the schedule from credentials. Only an explicitly enabled, saved session can resume.
export function dailyStore(file: string) {
  return {
    read() {
      try {
        return JSON.parse(readFileSync(file, "utf8"));
      } catch (e) {
        if (e instanceof Error && "code" in e && e.code === "ENOENT")
          return null;
        throw e;
      }
    },
    write(data: unknown) {
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      writeFileSync(file + ".tmp", JSON.stringify(data), { mode: 0o600 });
      renameSync(file + ".tmp", file);
    },
  };
}
export const owner = (s: { resource: string; client: string }) =>
  fp(JSON.stringify([s.resource, s.client]));
