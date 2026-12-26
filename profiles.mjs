import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { check, object } from "./common.mjs";

// Only Node can read command lines and environment variables. An HTTP request
// can select a reviewed profile by name, never supply or override its fields.
export async function loadProfiles(path) {
  const profiles = new Map();
  let file;
  try {
    file = await readFile(path, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return profiles;
    throw e;
  }
  let config;
  try {
    config = JSON.parse(file);
  } catch {
    throw Error("Invalid JSON in local stdio configuration.");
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
