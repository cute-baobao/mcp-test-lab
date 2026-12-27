import { randomBytes, createHash } from "node:crypto";
export const random = () => randomBytes(32).toString("base64url");
export const hash = (s) => createHash("sha256").update(s).digest("base64url");
export const fp = (s) =>
  s ? createHash("sha256").update(s).digest("hex").slice(0, 12) : null;
export class Notice extends Error {}
export function check(ok, msg) {
  if (!ok) throw new Notice(msg);
}
export const safe = (e) =>
  e instanceof Notice
    ? e.message
    : "Request failed. Check the URL, certificate and network.";
export const object = (v) => !!v && typeof v === "object" && !Array.isArray(v);
export const isAuthStatus = (status) => status === 401 || status === 403;

export function endpoint(value, { query = false } = {}) {
  const u = typeof value === "string" && URL.parse(value.trim());
  check(
    u &&
      !u.username &&
      !u.password &&
      !u.hash &&
      (query || !u.search) &&
      (u.protocol === "https:" ||
        (u.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname))),
    query
      ? "Use HTTPS or loopback HTTP without URL credentials or fragment."
      : "Use HTTPS or loopback HTTP without URL credentials, query or fragment.",
  );
  return u;
}

export function connectionOptions(input, profiles) {
  const { transport = "http", auth = "none", protocol = "auto" } = input;
  check(["http", "sse", "stdio"].includes(transport), "Invalid transport.");
  check(
    ["auto", "legacy", "modern"].includes(protocol),
    "Invalid protocol mode.",
  );
  if (transport === "stdio") {
    check(
      typeof input.profile === "string" && profiles.has(input.profile),
      "Unknown local profile.",
    );
    return { resource: input.profile, transport, protocol, auth: "none" };
  }
  const resource = endpoint(input.resource, { query: true }).href;
  check(["none", "bearer"].includes(auth), "Unsupported authentication mode.");
  const at =
    auth === "bearer" && typeof input.bearer === "string"
      ? input.bearer.trim()
      : null;
  check(
    auth !== "bearer" ||
      (typeof at === "string" && /^[\x21-\x7e]{1,16384}$/.test(at)),
    "Enter a valid bearer token.",
  );
  const headers = input.headers ?? {};
  check(
    object(headers) && Object.keys(headers).length <= 32,
    "Headers must be a JSON object (up to 32).",
  );
  const seen = new Set();
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    check(
      /^[A-Za-z0-9][\w-]{0,79}$/.test(key) &&
        !seen.has(lower) &&
        !/^(?:accept|host|cookie|set-cookie|authorization|origin|referer|connection|upgrade|transfer-encoding|te|trailer|expect|via|forwarded|x-mcp-lab|content-.*|sec-.*|proxy-.*|mcp-.*|x-forwarded-.*)$/i.test(
          key,
        ) &&
        typeof value === "string" &&
        /^[\x20-\x7e]{1,8192}$/.test(value),
      "Invalid, duplicate or reserved HTTP header.",
    );
    seen.add(lower);
  }
  return { resource, transport, protocol, auth, at, headers };
}

export function displayResource(s) {
  if (s.transport === "stdio") return s.resource;
  const u = new URL(s.resource);
  return u.origin + u.pathname + (u.search ? "?…" : "");
}

// Only connection credentials are known here. Tool payloads are user data.
export function scrub(value, secrets, { keys = false } = {}) {
  const values = [
    ...new Set(secrets.filter((s) => typeof s === "string" && s)),
  ].sort((a, b) => b.length - a.length);
  if (!values.length) return value;
  function redact(text) {
    for (const s of values) {
      if (s === text) return "[redacted]";
      if (s.length >= 4) text = text.replaceAll(s, "[redacted]");
      else
        text = text.replaceAll(s, (match, index, original) =>
          /[A-Za-z0-9]/.test(original[index - 1] ?? "") ||
          /[A-Za-z0-9]/.test(original[index + s.length] ?? "")
            ? match
            : "[redacted]",
        );
    }
    return text;
  }
  return JSON.parse(
    JSON.stringify(value, (_, item) => {
      if (typeof item === "string") return redact(item);
      // An echo server may also include a credential in a JSON property name.
      if (
        keys &&
        object(item) &&
        Object.keys(item).some((key) => redact(key) !== key)
      )
        return Object.fromEntries(
          Object.entries(item).map(([key, v]) => [redact(key), v]),
        );
      return item;
    }),
  );
}
