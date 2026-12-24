import { createServer } from "node:http";
import { hash, random } from "./oauth.mjs";
export async function demoServer(ttl = 45) {
  let origin, callback, grant, access, refresh, expiry;
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, origin);
    const send = (status, data) => {
      res.writeHead(status, {
        "content-type": "application/json",
        "cache-control": "no-store",
      });
      res.end(JSON.stringify(data));
    };
    try {
      if (req.headers.host !== new URL(origin).host) return send(403, {});
      let raw = "";
      for await (const part of req) {
        raw += part;
        if (raw.length > 32000) return send(413, {});
      }
      if (url.pathname === "/.well-known/oauth-authorization-server")
        return send(200, {
          issuer: origin,
          registration_endpoint: origin + "/register",
          authorization_endpoint: origin + "/authorize",
          token_endpoint: origin + "/token",
        });
      if (url.pathname === "/register") {
        const u = new URL(JSON.parse(raw).redirect_uris[0]);
        if (
          u.hostname !== "127.0.0.1" ||
          u.protocol !== "http:" ||
          u.pathname !== "/callback"
        )
          return send(400, {});
        callback = u.href;
        return send(201, { client_id: "demo" });
      }
      if (url.pathname === "/authorize") {
        if (!callback || url.searchParams.get("redirect_uri") !== callback)
          return send(400, {});
        grant = {
          code: random(),
          challenge: url.searchParams.get("code_challenge"),
        };
        const dest = new URL(callback);
        dest.searchParams.set("state", url.searchParams.get("state"));
        dest.searchParams.set("code", grant.code);
        res.writeHead(302, { location: dest.href });
        return res.end();
      }
      if (url.pathname === "/token") {
        const p = new URLSearchParams(raw);
        if (
          p.get("grant_type") === "authorization_code" &&
          grant &&
          p.get("code") === grant.code &&
          hash(p.get("code_verifier")) === grant.challenge
        )
          grant = null;
        else if (
          p.get("grant_type") !== "refresh_token" ||
          !refresh ||
          p.get("refresh_token") !== refresh
        )
          return send(400, { error: "invalid_grant" });
        access = random();
        refresh = random();
        expiry = Date.now() + ttl * 1000;
        return send(200, {
          access_token: access,
          refresh_token: refresh,
          expires_in: ttl,
          scope: "list",
          token_type: "Bearer",
        });
      }
      if (url.pathname !== "/mcp" || req.method !== "POST")
        return send(405, {});
      if (
        !access ||
        Date.now() >= expiry ||
        req.headers.authorization !== "Bearer " + access
      )
        return send(401, {});
      const { method, id, params } = JSON.parse(raw);
      if (id === undefined) {
        res.writeHead(202);
        return res.end();
      }
      const result =
        method === "initialize"
          ? {
              protocolVersion: params.protocolVersion,
              serverInfo: { name: "mock", version: "1" },
              capabilities: { tools: {} },
            }
          : {
              content: [{ type: "text", text: "demo" }],
              structuredContent: { notes: [] },
            };
      send(200, { jsonrpc: "2.0", id, result });
    } catch {
      send(400, {});
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
  return {
    origin,
    server,
    expire() {
      expiry = 0;
    },
  };
}
