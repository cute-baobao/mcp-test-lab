#!/usr/bin/env node
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

const help = [
  "MCP Test Lab",
  "",
  "  npx mcp-test-lab [--port 47831] [--config FILE] [--no-open]",
  "  npx mcp-test-lab cases --demo",
  "  npx mcp-test-lab cases FILE.json --url URL [--sse]",
  "  npx mcp-test-lab cases FILE.json --stdio NAME [--config FILE]",
  "",
  "  -p, --port       HTTP port on 127.0.0.1 (default PORT or 47831)",
  "      --config     Trusted stdio profiles (default ~/.mcp-test-lab/servers.local.json)",
  "      --no-open    Print the local URL without launching a browser",
  "  -v, --version    Show version",
  "  -h, --help       Show usage",
  "",
  "https://github.com/cute-baobao/mcp-test-lab#readme",
].join("\n");

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 12)) {
  console.error("MCP Test Lab requires Node.js 22.12 or newer.");
  process.exit(1);
}

const args = process.argv.slice(2);
const cases = args[0] === "cases";
let port;
async function main() {
  if (cases) {
    const { casesCli } = await import("../cases.mjs");
    return casesCli(args.slice(1), { installed: true });
  }
  const { values } = parseArgs({
    args,
    options: {
      version: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" },
      port: { type: "string", short: "p" },
      config: { type: "string" },
      "no-open": { type: "boolean" },
    },
  });
  if (values.help) return console.log(help);
  if (values.version) {
    const pkg = JSON.parse(
      await readFile(new URL("../package.json", import.meta.url), "utf8"),
    );
    return console.log(pkg.version);
  }
  const { check } = await import("../common.mjs");
  const value = values.port ?? (process.env.PORT || "47831");
  check(
    /^\d{1,5}$/.test(value) && +value > 0 && +value <= 65535,
    "Choose a port from 1 to 65535.",
  );
  port = Number(value);
  const built = await access(
    new URL("../dist/index.html", import.meta.url),
  ).then(
    () => true,
    () => false,
  );
  check(
    built,
    "Missing browser assets. Reinstall the packaged build or run npm ci and npm run build in the source checkout.",
  );
  const { labHome, installedProfiles } = await import("../profiles.mjs");
  const profiles = await installedProfiles(values.config);
  const { launch } = await import("../server.mjs");
  const desktop =
    ["darwin", "win32"].includes(process.platform) ||
    Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
  await launch({
    port,
    profiles,
    stateDir: join(labHome, ".state"),
    open:
      desktop &&
      !values["no-open"] &&
      !process.env.CI &&
      !process.env.SSH_CONNECTION,
  });
}

try {
  await main();
} catch (e) {
  const { Notice } = await import("../common.mjs");
  const message =
    e instanceof Notice
      ? e.message
      : e.code === "EADDRINUSE"
        ? "Port " +
          port +
          " is busy. Stop the other server or choose --port " +
          (port === 65535 ? 47831 : port + 1) +
          "."
        : e.code === "EACCES"
          ? "Permission denied. Check file access and port permissions."
          : e.code === "ENOENT"
            ? "Case file or local command not found."
            : e.code?.startsWith("ERR_PARSE_ARGS")
              ? "Invalid arguments. Run mcp-test-lab " +
                (cases ? "cases " : "") +
                "--help."
              : e.code === "ERR_MODULE_NOT_FOUND"
                ? "Missing dependencies. Check your npm installation."
                : "Unable to " +
                  (cases
                    ? "run cases. Check the case file and target."
                    : "start. Check the configuration and port.");
  console.error("MCP Test Lab: " + message);
  process.exitCode = cases ? 2 : 1;
}
