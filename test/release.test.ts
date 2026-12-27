import test from "node:test";
import assert from "node:assert/strict";
import { releasePlan, reviewArchive } from "../scripts/release.js";
import pkg from "../package.json" with { type: "json" };

const sha = "a".repeat(40);
const published = { name: "mcp-test-lab", version: "2.0.9" };

test("release plan increments patch, honors a higher version and never downgrades", () => {
  assert.deepEqual(releasePlan("2.0.0", published, sha), {
    version: "2.0.10",
    repeat: false,
  });
  assert.equal(releasePlan("2.0.9", published, sha).version, "2.0.10");
  assert.equal(releasePlan("2.1.0", published, sha).version, "2.1.0");
  assert.equal(releasePlan("3.0.0", published, sha).version, "3.0.0");
});
test("a rerun is idempotent and invalid metadata fails closed", () => {
  assert.deepEqual(
    releasePlan("2.0.0", { ...published, mcpTestLabCommit: sha }, sha),
    { version: "2.0.9", repeat: true },
  );
  for (const v of ["1.1", "1.2.0-rc.0", "01.2.3", undefined, "2.0.1\nx=y"])
    assert.throws(() => releasePlan(v!, published, sha));
  assert.throws(() =>
    releasePlan("2.0.0", { ...published, name: "other" }, sha),
  );
  assert.throws(() => releasePlan("2.0.0", published, "HEAD"));
});
test("the archive requires the executable, docs and built UI and rejects unexpected files", () => {
  const files = [
    "LICENSE",
    "package.json",
    "README.md",
    ...pkg.files.filter((f) => !f.includes("*")),
    ...["index-a.js", "schema.worker-a.js", "font-a.woff2", "style-a.css"].map(
      (f) => "dist/assets/" + f,
    ),
  ].map((path) => ({ path, size: 123, mode: 0o755 }));
  reviewArchive(files);
  for (const path of [
    "servers.local.json",
    ".npmrc",
    "dist/.env",
    "test/example.mjs",
    "dist/assets/index.js.map",
  ])
    assert.throws(() => reviewArchive([...files, { path, size: 12 }]));
  for (const missing of [
    "lib/bin/mcp-test-lab.js",
    "README.zh-CN.md",
    "dist/assets/schema.worker-a.js",
    "dist/index.html",
  ])
    assert.throws(() => reviewArchive(files.filter((f) => f.path !== missing)));
  assert.throws(() => reviewArchive(files.map((f) => ({ ...f, mode: 0o644 }))));
});
