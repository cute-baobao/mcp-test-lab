import { randomBytes, createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export const random = () => randomBytes(32).toString("base64url");
export const hash = (s) => createHash("sha256").update(s).digest("base64url");
export const fp = (s) =>
  s ? createHash("sha256").update(s).digest("hex").slice(0, 12) : null;
export class Notice extends Error {}
export function check(ok, msg) {
  if (!ok) throw new Notice(msg);
}
export const safe = (e) =>
  e instanceof Notice ? e.message : "请求失败，请检查网络、证书和服务地址。";

export async function json(url, body, form = false) {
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
          body: form ? new URLSearchParams(body) : JSON.stringify(body),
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
export async function prepare(
  { resource, clientId, scope },
  callback,
  demo = false,
) {
  const url = URL.parse(resource);
  check(
    url &&
      (demo || url.protocol === "https:") &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname.replace(/\/$/, "") === "/mcp",
    "请输入完整的 HTTPS /mcp 地址",
  );
  const origin = url.origin;
  const { status, data: m } = await json(
    origin + "/.well-known/oauth-authorization-server",
  );
  check(
    status === 200 && m?.issuer?.replace(/\/$/, "") === origin,
    "无法确认授权服务的 issuer",
  );
  const endpoint = (k) => {
    const u = URL.parse(m[k]);
    check(
      u && u.origin === origin && !u.username && !u.password && !u.hash,
      "授权端点缺失或与 MCP 不同源",
    );
    return u.href;
  };
  const token = endpoint("token_endpoint"),
    auth = new URL(endpoint("authorization_endpoint"));
  let client = clientId?.trim();
  if (!client) {
    const r = await json(endpoint("registration_endpoint"), {
      client_name: "HyNote Token Lab",
      redirect_uris: [callback],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    });
    check(
      [200, 201].includes(r.status) &&
        typeof r.data?.client_id === "string" &&
        r.data.client_id,
      "客户端注册失败，请填写已注册的公共 Client ID",
    );
    client = r.data.client_id;
  }
  const state = random(),
    verifier = random();
  const config = {
    resource: origin + "/mcp",
    client,
    token,
    scope: scope === "list read" ? "list read" : "list",
    demo,
  };
  for (const [k, v] of Object.entries({
    response_type: "code",
    client_id: client,
    redirect_uri: callback,
    scope: config.scope,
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
export function exchange(p, code) {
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
export function renew(s, rt = s.rt) {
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
export function pair(config, r) {
  check(
    r.status === 200,
    "Token HTTP " + r.status + " · " + (r.code || "未签发"),
  );
  const d = r.data;
  check(
    typeof d?.access_token === "string" &&
      d.access_token &&
      Number.isFinite(d.expires_in) &&
      d.expires_in > 0 &&
      (!d.token_type || d.token_type.toLowerCase() === "bearer"),
    "令牌响应不完整，请重新授权",
  );
  const { resource, client, token, scope, demo } = config;
  const now = Date.now(),
    rt = d.refresh_token ?? config.rt;
  check(typeof rt === "string" && rt, "没有收到 Refresh Token，请检查授权配置");
  return {
    resource,
    client,
    token,
    demo,
    scope: d.scope ?? scope,
    at: d.access_token,
    rt,
    issued: now,
    expires: now + d.expires_in * 1000,
    rtExpires: d.refresh_token_expires_in
      ? now + d.refresh_token_expires_in * 1000
      : null,
    generation: (config.generation ?? -1) + 1,
  };
}

// The transport must surface the original 401 to the selected refresh policy.
export async function probe(s) {
  let status = 0;
  const client = new Client({ name: "hynote-token-lab", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(s.resource), {
    fetch: async (url, init) => {
      check(new URL(url).href === s.resource, "MCP 地址不匹配");
      const headers = new Headers(init.headers);
      headers.set("Authorization", "Bearer " + s.at);
      const r = await fetch(url, {
        ...init,
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      });
      if (init.method === "POST") status = r.status;
      return r;
    },
  });
  try {
    await client.connect(transport, { timeout: 15000 });
    const result = await client.callTool(
      { name: "list-notes", arguments: { page: 0, page_size: 1 } },
      undefined,
      { timeout: 15000 },
    );
    check(
      !result.isError && Array.isArray(result.structuredContent?.notes),
      "list-notes 没有返回有效列表",
    );
    return 200;
  } catch (e) {
    if (status === 401 || e.code === 401) return 401;
    throw e instanceof Notice
      ? e
      : new Notice("MCP 调用失败 · HTTP " + (status || "无响应"));
  } finally {
    await client.close().catch(() => {});
  }
}
