import assert from "node:assert/strict";
import { appendFile, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const name = "mcp-test-lab";
const registry = "https://registry.npmjs.org/" + name;
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
function parse(version: unknown) {
  assert.ok(
    typeof version === "string" && versionPattern.test(version),
    "Use a stable major.minor.patch version",
  );
  const parts = version.split(".").map(Number);
  assert.ok(parts.every(Number.isSafeInteger), "Invalid version component");
  return parts;
}

export function releasePlan(
  base: string,
  published: { name: string; version: string; mcpTestLabCommit?: string },
  sha: string,
) {
  assert.match(sha, /^[a-f0-9]{40}$/);
  assert.equal(published.name, name);
  const target = parse(base);
  const current = parse(published.version);
  if (published.mcpTestLabCommit === sha)
    return { version: published.version, repeat: true };
  const diff = target.findIndex((part, i) => part !== current[i]);
  if (diff >= 0 && target[diff] > current[diff])
    return { version: base, repeat: false };
  current[2]++;
  assert.ok(Number.isSafeInteger(current[2]));
  return { version: current.join("."), repeat: false };
}

async function latest() {
  const response = await fetch(registry + "/latest", {
    headers: { "cache-control": "no-cache" },
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  });
  assert.ok(response.ok, "npm latest lookup failed: " + response.status);
  return response.json();
}

export function reviewArchive(
  files: { path: string; mode?: number; size: number }[],
) {
  const expected = new Set([
    "package.json",
    "LICENSE",
    "README.md",
    "README.zh-CN.md",
    "lib/bin/mcp-test-lab.js",
    "lib/src/cases.js",
    "lib/src/cli.js",
    "lib/src/cli-schema.js",
    "lib/src/common.js",
    "lib/src/daily.js",
    "lib/src/demo.js",
    "lib/src/lab.js",
    "lib/src/mcp.js",
    "lib/src/oauth.js",
    "lib/src/profiles.js",
    "lib/src/server.js",
    "lib/examples/demo-rpc.js",
    "lib/examples/stdio.js",
    "examples/smoke.json",
    "dist/index.html",
    "dist/lab.svg",
    "dist/third-party-licenses.txt",
  ]);
  const assets = new Set();
  for (const { path, size, mode } of files) {
    assert.ok(size > 0 && size < 2_000_000, "Unexpected size: " + path);
    if (path === "lib/bin/mcp-test-lab.js")
      assert.ok((mode ?? 0) & 0o111, "Missing CLI executable bit");
    if (expected.delete(path)) continue;
    assert.match(path, /^dist\/assets\/[\w.-]+\.(?:js|css|woff2)$/);
    assets.add(
      path.endsWith(".woff2")
        ? "font"
        : path.endsWith(".css")
          ? "css"
          : path.startsWith("dist/assets/schema.worker-")
            ? "worker"
            : "js",
    );
  }
  assert.deepEqual([...expected], [], "Missing required package files");
  assert.deepEqual(assets, new Set(["font", "css", "js", "worker"]));
}

async function prepare() {
  const manifest = JSON.parse(await readFile("package.json", "utf8"));
  const sha = process.env.GITHUB_SHA;
  assert.ok(
    sha && process.env.GITHUB_OUTPUT,
    "Missing GitHub release environment",
  );
  assert.equal(manifest.name, name);
  assert.equal(
    manifest.repository.url,
    "git+https://github.com/cute-baobao/mcp-test-lab.git",
  );
  assert.equal(manifest.publishConfig.registry, "https://registry.npmjs.org/");
  assert.equal(manifest.publishConfig.access, "public");
  assert.equal(manifest.license, "MIT");
  assert.equal(manifest.bin[name], "lib/bin/mcp-test-lab.js");
  for (const key of ["preinstall", "install", "postinstall"])
    assert.ok(!manifest.scripts[key], "Unexpected install script: " + key);
  const published = await latest();
  const { version, repeat } = releasePlan(manifest.version, published, sha);
  console.log(
    "Registry:",
    published.version,
    "candidate:",
    version,
    repeat ? "(already released)" : "",
  );
  // Version only this runner's copy. Never write a second commit to main.
  manifest.version = version;
  manifest.mcpTestLabCommit = sha;
  await writeFile("package.json", JSON.stringify(manifest, null, 2) + "\n");
  const [pack] = JSON.parse(
    execFileSync("npm", ["pack", "--ignore-scripts", "--json"], {
      encoding: "utf8",
    }),
  );
  assert.equal(pack.filename, name + "-" + version + ".tgz");
  assert.equal(pack.version, version);
  reviewArchive(pack.files);
  const bytes = await readFile(pack.filename);
  const digest = createHash("sha256").update(bytes).digest("hex");
  const integrity =
    "sha512-" + createHash("sha512").update(bytes).digest("base64");
  assert.equal(pack.integrity, integrity);
  console.log("Validated", pack.files.length, "files;", bytes.length, "bytes");
  const outputs = {
    file: pack.filename,
    version,
    repeat,
    digest,
    integrity,
    base: published.version,
  };
  await appendFile(
    process.env.GITHUB_OUTPUT,
    Object.entries(outputs)
      .map(([k, v]) => k + "=" + v + "\n")
      .join(""),
  );
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await prepare();
