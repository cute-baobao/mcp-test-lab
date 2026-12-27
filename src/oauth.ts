import { check, endpoint, hash, random } from "./common.js";
export { check, fp, hash, Notice, random, safe } from "./common.js";
export { probe } from "./mcp.js";

async function json(
  url: string | URL,
  body?: Record<string, string | string[]>,
  form = false,
) {
  const r = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: {
            "Content-Type": form
              ? "application/x-www-form-urlencoded"
              : "application/json",
          },
          body: form
            ? new URLSearchParams(body as Record<string, string>)
            : JSON.stringify(body),
        }
      : {}),
  });
  const data = await r.json().catch(() => null);
  const code = [
    "invalid_grant",
    "invalid_client",
    "invalid_scope",
    "invalid_request",
    "invalid_target",
    "unauthorized_client",
    "access_denied",
    "temporarily_unavailable",
  ].includes(data?.error)
    ? data.error
    : null;
  return { status: r.status, data, code };
}

const canonical = (url: URL) => url.href.replace(/\/$/, "");

async function getIssuer(resource: URL, trusted?: string) {
  if (trusted?.trim()) return endpoint(trusted);
  const path = resource.pathname.replace(/\/$/, "");
  for (const suffix of new Set([path, ""])) {
    const r = await json(
      resource.origin + "/.well-known/oauth-protected-resource" + suffix,
    );
    if (r.status !== 200 || !r.data?.authorization_servers?.length) continue;
    if (r.data.resource)
      check(
        canonical(endpoint(r.data.resource)) === canonical(resource),
        "OAuth resource mismatch.",
      );
    const issuer = endpoint(r.data.authorization_servers[0]);
    check(
      issuer.origin === resource.origin,
      "This server uses a separate OAuth issuer. Verify and enter its trusted issuer URL.",
    );
    return issuer;
  }
  return new URL(resource.origin);
}

async function metadata(issuer: URL) {
  const path = issuer.pathname.replace(/\/$/, "");
  for (const url of new Set([
    issuer.origin + "/.well-known/oauth-authorization-server" + path,
    issuer.origin + "/.well-known/openid-configuration" + path,
    canonical(issuer) + "/.well-known/openid-configuration",
  ])) {
    const { status, data } = await json(url);
    if (status !== 200 || !data?.issuer) continue;
    check(
      canonical(endpoint(data.issuer)) === canonical(issuer),
      "OAuth issuer mismatch.",
    );
    check(
      !data.code_challenge_methods_supported ||
        data.code_challenge_methods_supported.includes("S256"),
      "OAuth issuer does not advertise PKCE S256.",
    );
    return data;
  }
  check(
    false,
    "OAuth metadata unavailable. Check the issuer or use a bearer token.",
  );
}

export async function prepare(
  {
    resource,
    clientId,
    scope,
    issuer: trusted,
    protocol = "auto",
  }: {
    resource: string;
    clientId?: string;
    scope?: string;
    issuer?: string;
    protocol?: string;
  },
  callback: string,
  demo = false,
) {
  const url = endpoint(resource);
  check(
    ["auto", "legacy", "modern"].includes(protocol),
    "Invalid protocol mode.",
  );
  const issuer = await getIssuer(url, trusted);
  const m = await metadata(issuer);
  const field = (k: string) => {
    check(
      m[k],
      k === "registration_endpoint"
        ? "Dynamic registration unavailable. Enter a public client ID."
        : "Missing OAuth endpoint.",
    );
    const u = endpoint(m[k], { query: true });
    check(
      u.origin === issuer.origin,
      "OAuth endpoint must match the trusted issuer origin.",
    );
    return u.href;
  };
  const token = field("token_endpoint"),
    auth = new URL(field("authorization_endpoint"));
  let client = clientId?.trim();
  if (!client) {
    const r = await json(field("registration_endpoint"), {
      client_name: "MCP Test Lab",
      redirect_uris: [callback],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    });
    check(
      [200, 201].includes(r.status) &&
        typeof r.data?.client_id === "string" &&
        r.data.client_id,
      "Client registration failed. Enter a registered public client ID.",
    );
    client = r.data.client_id;
  }
  const state = random(),
    verifier = random();
  check(client, "Missing public client ID.");
  const config = {
    resource: url.href,
    issuer: m.issuer,
    client,
    token,
    scope: scope?.trim().split(/\s+/).join(" ") || "",
    demo,
    auth: "oauth" as const,
    transport: "http" as const,
    protocol,
  };
  for (const [k, v] of Object.entries({
    response_type: "code",
    client_id: client,
    redirect_uri: callback,
    ...(config.scope ? { scope: config.scope } : {}),
    state,
    resource: config.resource,
    code_challenge: hash(verifier),
    code_challenge_method: "S256",
  }))
    auth.searchParams.set(k, v);
  return {
    url: auth.href,
    state,
    verifier,
    callback,
    config,
    until: Date.now() + 600000,
  };
}

export function exchange(p: Awaited<ReturnType<typeof prepare>>, code: string) {
  return json(
    p.config.token,
    {
      grant_type: "authorization_code",
      code,
      client_id: p.config.client,
      redirect_uri: p.callback,
      resource: p.config.resource,
      code_verifier: p.verifier,
    },
    true,
  );
}

export function renew(s: TokenConfig, rt = s.rt) {
  check(rt, "No refresh token. Sign in again or request offline access.");
  return json(
    s.token,
    {
      grant_type: "refresh_token",
      client_id: s.client,
      resource: s.resource,
      refresh_token: rt,
    },
    true,
  );
}

type TokenConfig = {
  resource: string;
  client: string;
  token: string;
  issuer?: string;
  scope?: string;
  demo?: boolean;
  protocol?: string;
  rt?: string | null;
  rtExpires?: number | null;
  generation?: number;
};
export function pair(
  config: TokenConfig,
  r: { status: number; code?: string | null; data?: Record<string, unknown> },
) {
  check(
    r.status === 200,
    "Token HTTP " + r.status + " · " + (r.code || "No token issued"),
  );
  const d = r.data;
  check(
    typeof d?.access_token === "string" &&
      /^[\x21-\x7e]+$/.test(d.access_token) &&
      (d.expires_in == null ||
        (typeof d.expires_in === "number" &&
          Number.isFinite(d.expires_in) &&
          d.expires_in > 0)) &&
      (!d.token_type ||
        (typeof d.token_type === "string" &&
          d.token_type.toLowerCase() === "bearer")) &&
      (d.refresh_token == null ||
        (typeof d.refresh_token === "string" && d.refresh_token)) &&
      (d.scope == null || typeof d.scope === "string"),
    "Invalid token response.",
  );
  const now = Date.now(),
    rt = d.refresh_token ?? config.rt ?? null;
  return {
    resource: config.resource,
    issuer: config.issuer,
    client: config.client,
    token: config.token,
    demo: config.demo,
    auth: "oauth" as const,
    transport: "http" as const,
    protocol: (config.protocol || "auto") as "auto" | "legacy" | "modern",
    scope: d.scope ?? config.scope ?? "",
    at: d.access_token,
    rt,
    issued: now,
    expires: d.expires_in ? now + d.expires_in * 1000 : null,
    rtExpires:
      typeof d.refresh_token_expires_in === "number" &&
      d.refresh_token_expires_in > 0
        ? now + d.refresh_token_expires_in * 1000
        : rt === config.rt
          ? (config.rtExpires ?? null)
          : null,
    generation: (config.generation ?? -1) + 1,
  };
}
