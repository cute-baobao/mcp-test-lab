import { createServer } from "node:http";
import { once } from "node:events";
import { hash, random } from "./common.js";
import { demoPeer } from "../examples/demo-rpc.js";
export async function demoServer(ttl = 45) {
  let origin: string,
    callback: string,
    grant: { code: string; challenge: string } | null,
    access: string,
    refresh: string,
    expiry: number;
  const legacy = demoPeer();
  const modern = demoPeer({ modern: true });
  const server = createServer(async (req, res) => {
    const url = URL.parse(req.url ?? "/", origin);
    const send = (status: number, data: unknown) => {
      res.writeHead(status, {
        "content-type": "application/json",
        "cache-control": "no-store",
      });
      res.end(JSON.stringify(data));
    };
    try {
      if (!url || req.headers.host !== new URL(origin).host)
        return send(403, {});
      let size = 0;
      const parts = [];
      for await (const part of req) {
        size += part.length;
        if (size > 1024 * 1024) return send(413, {});
        parts.push(part);
      }
      const raw = Buffer.concat(parts).toString("utf8");
      if (url.pathname === "/.well-known/oauth-authorization-server")
        return send(200, {
          issuer: origin,
          code_challenge_methods_supported: ["S256"],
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
          challenge: url.searchParams.get("code_challenge") ?? "",
        };
        const dest = new URL(callback);
        dest.searchParams.set("state", url.searchParams.get("state") ?? "");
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
          hash(p.get("code_verifier") ?? "") === grant.challenge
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
          scope: "demo",
          token_type: "Bearer",
        });
      }
      if (
        !["/mcp", "/demo", "/modern"].includes(url.pathname) ||
        req.method !== "POST"
      )
        return send(405, {});
      if (
        url.pathname === "/mcp" &&
        (!access ||
          Date.now() >= expiry ||
          req.headers.authorization !== "Bearer " + access)
      )
        return send(401, {});
      const payload = JSON.parse(raw);
      const reply = url.pathname === "/modern" ? modern : legacy;
      const stream = (value: unknown) => {
        if (res.destroyed) return;
        if (!res.headersSent)
          res.writeHead(200, {
            "content-type": "text/event-stream",
            "cache-control": "no-store",
          });
        res.write("event: message\ndata: " + JSON.stringify(value) + "\n\n");
      };
      const result = await reply(payload, stream);
      if (!result) {
        res.writeHead(202);
        return res.end();
      }
      if (res.headersSent) {
        stream(result);
        return res.end();
      }
      send(200, result);
    } catch {
      if (res.headersSent) res.end();
      else send(400, {});
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin =
    "http://127.0.0.1:" +
    (server.address() as import("node:net").AddressInfo).port;
  return {
    origin,
    server,
    expire() {
      expiry = 0;
    },
  };
}
