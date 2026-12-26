import { readFile } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { check, Notice, object } from "./common.mjs";

// Only Node can read command lines and environment variables. An HTTP request
// can select a reviewed profile by name, never supply or override its fields.
export async function loadProfiles(path, { optional = true } = {}) {
  const profiles = new Map();
  let file;
  try {
    file = await readFile(path, "utf8");
  } catch (e) {
    if (optional && e.code === "ENOENT") return profiles;
    throw new Notice(
      "Cannot read stdio configuration. Check the path and permissions.",
    );
  }
  let config;
  try {
    config = JSON.parse(file);
  } catch {
    throw new Notice("Invalid JSON in local stdio configuration.");
  }
  check(object(config?.mcpServers), "Expected a local mcpServers object.");
  for (const [name, item] of Object.entries(config.mcpServers)) {
    check(
      name.trim() &&
        object(item) &&
        typeof item.command === "string" &&
        item.command.trim() &&
        (!item.args ||
          (Array.isArray(item.args) &&
            item.args.every((x) => typeof x === "string"))) &&
        (!item.env ||
          (object(item.env) &&
            Object.values(item.env).every((x) => typeof x === "string"))) &&
        (!item.cwd || typeof item.cwd === "string"),
      "Invalid stdio profile. Check command, args, env and cwd.",
    );
    profiles.set(name, {
      command: item.command,
      args: item.args || [],
      env: item.env || {},
      cwd: resolve(dirname(path), item.cwd || "."),
      stderr: "ignore",
    });
  }
  return profiles;
}

// An npx cache is temporary and the current directory may be an unrelated
// checkout. Only load user-level profiles or an explicitly selected file.
export const labHome = join(homedir(), ".mcp-test-lab");
export async function installedProfiles(path = process.env.MCP_LAB_CONFIG) {
  const profiles = await loadProfiles(
    path ?? join(labHome, "servers.local.json"),
    {
      optional: path === undefined,
    },
  );
  if (!profiles.has("lab-stdio")) {
    profiles.set("lab-stdio", {
      command: process.execPath,
      args: [fileURLToPath(new URL("./examples/stdio.mjs", import.meta.url))],
      cwd: fileURLToPath(new URL("./examples/", import.meta.url)),
      env: {},
      stderr: "ignore",
    });
  }
  return profiles;
}
