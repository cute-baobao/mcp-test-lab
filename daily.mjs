import { mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { dirname } from "node:path";
import { check, fp } from "./common.mjs";

export function day(ms) {
  const d = new Date(ms);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function due(time, now, last, catchUp = false) {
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
export function dailyStore(file) {
  return {
    read() {
      try {
        return JSON.parse(readFileSync(file, "utf8"));
      } catch (e) {
        if (e.code === "ENOENT") return null;
        throw e;
      }
    },
    write(data) {
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      writeFileSync(file + ".tmp", JSON.stringify(data), { mode: 0o600 });
      renameSync(file + ".tmp", file);
    },
  };
}
export const owner = (s) => fp(JSON.stringify([s.resource, s.client]));
