// Test the actual public artifact from outside the checkout, with no dev tools
// or optional native dependencies installed alongside the consumer's copy.
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import {
  mkdtemp,
  mkdir,
  readdir,
  rm,
  writeFile,
  copyFile,
} from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import pkg from "../package.json" with { type: "json" };

const run = promisify(execFile);
const temp = await mkdtemp(join(tmpdir(), "mcp-test-lab-package-"));
const cwd = join(temp, "clean project");
const npm = process.env.npm_execpath;
assert.ok(npm, "Run via npm run test:package");
const env: NodeJS.ProcessEnv = {
  ...process.env,
  HOME: temp,
  USERPROFILE: temp,
  CI: "true",
};
delete env.MCP_LAB_CONFIG;
delete env.MCP_LAB_BEARER;
delete env.MCP_LAB_HEADERS;
delete env.PORT;
const execute = (args: string[]) =>
  run(process.execPath, args, { cwd, env, timeout: 30000 });

async function verifyDashboard(entry: string) {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = String((probe.address() as import("node:net").AddressInfo).port);
  await new Promise((resolve) => probe.close(resolve));
  const base = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, [entry, "--port", port], {
    cwd,
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  const closed = once(child, "close");
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  try {
    for (
      let i = 0;
      i < 200 && child.exitCode === null && !output.includes(base);
      i++
    )
      await delay(50);
    assert.ok(output.includes(base), "CLI did not print the requested URL");
    const html = await (await fetch(base)).text();
    assert.match(html, /MCP Test Lab/);
    const paths = Array.from(
      html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),
      (m) => m[1],
    );
    assert.ok(
      paths.some((s) => s.endsWith(".js")) &&
        paths.some((s) => s.endsWith(".css")),
    );
    for (const path of [...paths, "/lab.svg", "/third-party-licenses.txt"])
      assert.equal((await fetch(base + path)).status, 200, path);
    const headers = {
      "Content-Type": "application/json",
      Origin: base,
      "X-MCP-Lab": "1",
    };
    const action = async (data: Record<string, unknown>) => {
      const response = await fetch(base + "/api/action", {
        method: "POST",
        headers,
        body: JSON.stringify(data),
      });
      assert.equal(response.status, 200);
      return response.json();
    };
    const state = await (await fetch(base + "/api/state", { headers })).json();
    assert.deepEqual(state.profiles, ["lab-stdio"]);
    const { connectionId } = await action({
      action: "connect",
      transport: "stdio",
      profile: "lab-stdio",
    });
    const { report } = await action({
      action: "request",
      connectionId,
      method: "tools/call",
      params: {
        name: "calculate",
        arguments: { a: 24, operation: "add", b: 18 },
      },
    });
    assert.equal(report.response.result.structuredContent.value, 42);
    await action({ action: "disconnect", connectionId });
    await assert.rejects(
      execute([entry, "--no-open", "--port", port]),
      (e: { code?: number | string; stderr: string; stdout: string }) =>
        e.code === 1 && /busy/.test(e.stderr),
    );
  } finally {
    child.kill("SIGTERM");
    await closed;
  }
}

try {
  await mkdir(cwd);
  const archive = process.argv[2]
    ? resolve(process.argv[2])
    : join(temp, pkg.name + "-" + pkg.version + ".tgz");
  if (!process.argv[2])
    await run(process.execPath, [npm, "pack", "--pack-destination", temp]);
  await writeFile(join(cwd, "package.json"), '{"private":true}');
  await run(
    process.execPath,
    [
      npm,
      "install",
      "--ignore-scripts",
      "--omit=dev",
      "--omit=optional",
      "--no-audit",
      "--no-fund",
      archive,
    ],
    { cwd, timeout: 90000 },
  );
  const folder = join(cwd, "node_modules", pkg.name);
  const entry = join(folder, pkg.bin["mcp-test-lab"]);
  const files = await readdir(folder, { recursive: true });
  for (const file of files)
    assert.doesNotMatch(
      file,
      /(^|[\\/])(?:\.|node_modules|test|coverage|scripts|ui|e2e)|\.local\.json$|\.tgz$|\.map$/i,
    );
  assert.ok(files.some((name) => name.includes("schema.worker-")));
  assert.ok(files.some((name) => name.endsWith(".woff2")));
  assert.deepEqual(
    (await readdir(join(cwd, "node_modules"))).filter((name) =>
      ["vite", "react", "playwright"].includes(name),
    ),
    [],
  );
  if (process.env.CI_PACKAGE_AUDIT === "true") {
    // Audit the actual dependency tree npm resolved for a new user.
    const audit = await execute([
      npm,
      "audit",
      "--audit-level=low",
      "--registry=https://registry.npmjs.org/",
    ]);
    console.log(audit.stdout.trim());
  }
  const version = await execute([
    npm,
    "exec",
    "--offline",
    "--",
    "mcp-test-lab",
    "--version",
  ]);
  assert.equal(
    version.stdout.trim(),
    process.env.EXPECTED_VERSION || pkg.version,
  );
  assert.match((await execute([entry, "--help"])).stdout, /--config/);
  await assert.rejects(
    execute([entry, "--port", "65536"]),
    (e: { code?: number | string; stderr: string; stdout: string }) =>
      e.code === 1 && /port/.test(e.stderr),
  );
  await assert.rejects(
    execute([entry, "--config", "missing.json"]),
    (e: { code?: number | string; stderr: string; stdout: string }) =>
      e.code === 1 && /configuration/.test(e.stderr),
  );
  await writeFile(join(cwd, "servers.local.json"), "not trusted or valid");
  await copyFile(
    join(folder, "examples", "smoke.json"),
    join(cwd, "my cases.json"),
  );
  const fixture = join(folder, "lib", "examples", "stdio.js");
  await writeFile(
    join(cwd, "trusted.json"),
    JSON.stringify({
      mcpServers: { example: { command: process.execPath, args: [fixture] } },
    }),
  );
  for (const args of [
    ["--demo"],
    ["--demo", "--protocol", "modern"],
    ["my cases.json", "--stdio", "lab-stdio"],
    ["my cases.json", "--stdio", "example", "--config", "trusted.json"],
  ])
    assert.match(
      (await execute([entry, "cases", ...args])).stdout,
      /6\/6 passed/,
    );
  // Resolve the package bin the way npx does, from an isolated consumer project.
  async function json(...args: string[]) {
    const { stdout } = await execute([
      npm!,
      "exec",
      "--offline",
      "--",
      "mcp-test-lab",
      ...args,
      "--json",
    ]);
    // npm itself can print warnings. Direct bin tests check stderr separately.
    const output = JSON.parse(stdout);
    assert.equal(output.ok, true);
    return output.result;
  }
  assert.equal((await json("inspect", "--demo")).server.name, "lab-demo");
  assert.equal(
    (await json("list", "tools", "--stdio", "lab-stdio")).tools.length,
    4,
  );
  const calculation = await json(
    "call",
    "calculate",
    "--demo",
    "--args",
    JSON.stringify({ a: 24, operation: "add", b: 18 }),
  );
  assert.equal(calculation.structuredContent.value, 42);
  assert.equal(
    (await json("cases", "my cases.json", "--stdio", "lab-stdio")).passed,
    6,
  );
  await assert.rejects(
    execute([entry, "call", "calculate", "--demo", "--json"]),
    (e: { code?: number | string; stderr: string; stdout: string }) =>
      e.code === 2 && JSON.parse(e.stdout).kind === "schema_error",
  );
  await verifyDashboard(entry);
  console.log(
    "Package OK · npm executable, built assets, config isolation, HTTP, stdio, CLI cases and shutdown",
  );
} finally {
  await rm(temp, { recursive: true, force: true });
}
