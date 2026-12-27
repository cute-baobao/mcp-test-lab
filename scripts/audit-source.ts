import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

// Reject accidental local state and common token formats without printing matches.
const paths = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
const privateFile =
  /(?:^|\/)(?:\.env(?:\..*)?|\.npmrc|\.state|node_modules|[^/]*\.local\.json|[^/]*\.(?:pem|key|p12|tgz))$/i;
const secret =
  /(?:npm_[A-Za-z0-9]{32,}|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{55,}|-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----)/;
for (const path of paths) {
  assert.ok(
    !/\.[cm]?jsx?$/i.test(path),
    "Use TypeScript for source files: " + path,
  );
  assert.ok(
    !privateFile.test(path) && !/(?:^|\/)(?:\.state|node_modules)\//.test(path),
    "Private or generated file: " + path,
  );
  if (!path.endsWith(".png"))
    assert.ok(
      !secret.test(readFileSync(path, "utf8")),
      "Possible credential in " + path,
    );
}
const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
for (const [path, dep] of Object.entries<{
  resolved?: string;
  integrity?: string;
}>(lock.packages)) {
  if (!path) continue;
  assert.ok(
    dep.resolved?.startsWith("https://registry.npmjs.org/"),
    "Unexpected package source: " + path,
  );
  assert.ok(
    dep.integrity?.startsWith("sha512-"),
    "Missing SHA-512 integrity: " + path,
  );
}
const commands = [];
for (const doc of ["README.md", "README.zh-CN.md"]) {
  const text = readFileSync(doc, "utf8");
  for (const m of text.matchAll(/\x60{3}json\n([\s\S]+?)\n\x60{3}/g))
    JSON.parse(m[1]);
  commands.push(
    text.split("\n").filter((line) => line.startsWith("npx mcp-test-lab")),
  );
}
assert.ok(commands[0].includes("npx mcp-test-lab"));
assert.deepEqual(
  commands[0],
  commands[1],
  "Keep the bilingual npm examples in sync",
);
console.log(
  "Source checks passed:",
  paths.length,
  "tracked files and",
  Object.keys(lock.packages).length - 1,
  "locked dependencies.",
);
