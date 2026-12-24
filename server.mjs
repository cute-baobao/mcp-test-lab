import { dailyStore } from "./daily.mjs";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { Lab } from "./lab.mjs";
import { demoServer } from "./demo.mjs";
import { check, prepare, exchange, pair, safe, Notice } from "./oauth.mjs";

const port = Number(process.env.PORT || 47831);
const base = "http://127.0.0.1:" + port;
let entry, pending;
async function key(method, ...args) {
  try {
    if (!entry) {
      const { AsyncEntry } = await import("@napi-rs/keyring");
      entry = new AsyncEntry("HyNote Token Lab", "local-" + port);
    }
    return await entry[method](...args);
  } catch {
    throw new Notice("无法访问系统钥匙串，请检查权限");
  }
}
const lab = new Lab(
  {
    setPassword: (s) => key("setPassword", s),
    getPassword: () => key("getPassword"),
    deleteCredential: () => key("deleteCredential"),
  },
  undefined,
  dailyStore(
    fileURLToPath(new URL("./.state/" + port + ".json", import.meta.url)),
  ),
);
const demo = await demoServer();
const callback = base + "/callback";
const state = () => ({ ...lab.view(), pending: !!pending, callback });
async function act(a) {
  if (a.action === "disconnect") {
    pending = null;
    return lab.disconnect({ forget: a.forget === true });
  }
  if (a.action === "saveSession") return lab.enablePersistence();
  if (a.action === "cancel") {
    pending = null;
    return;
  }
  if (a.action === "restore") {
    check(!pending, "请先取消授权");
    return lab.restore();
  }
  if (a.action === "connect") {
    check(!lab.session && !pending, "请先结束当前连接");
    const opts = a.demo ? { resource: demo.origin + "/mcp" } : a;
    const p = await prepare(opts, callback, !!a.demo);
    pending = { ...p, persist: a.persist === true };
    return p.url;
  }
  return lab.action(a.action, a);
}
const app = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'",
  );
  const send = (status, data, type = "application/json") => {
    res.writeHead(status, { "Content-Type": type });
    res.end(type === "application/json" ? JSON.stringify(data) : data);
  };
  if (req.headers.host !== new URL(base).host) return send(403, {});
  try {
    const url = new URL(req.url, base),
      path = url.pathname;
    if (req.method === "GET" && path === "/callback") {
      const p = pending;
      check(p && url.searchParams.get("state") === p.state, "无效的授权回调");
      pending = null;
      try {
        await lab.run("授权", async () => {
          check(Date.now() < p.until, "授权已超时");
          const code = url.searchParams.get("code");
          check(code, "未完成授权");
          const iss = url.searchParams.get("iss");
          check(
            !iss || iss === new URL(p.config.resource).origin,
            "授权签发方不匹配",
          );
          await lab.connect(pair(p.config, await exchange(p, code)), p.persist);
        });
      } catch {}
      res.writeHead(303, { location: "/" });
      return res.end();
    }
    if (path.startsWith("/api/")) {
      if (
        req.headers["x-token-lab"] !== "1" ||
        (req.method === "POST" && req.headers.origin !== base)
      )
        return send(403, {});
      if (path === "/api/state" && req.method === "GET")
        return send(200, state());
      if (path === "/api/action" && req.method === "POST") {
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 8000) return send(413, {});
        }
        const a = JSON.parse(body);
        const url = await lab.run("操作", () => act(a));
        return send(200, { ...state(), url });
      }
    }
    if (
      req.method !== "GET" ||
      (path !== "/" && !/^\/assets\/[\w.-]+\.(js|css)$/.test(path))
    )
      return send(404, {});
    const file = path === "/" ? "/index.html" : path;
    return send(
      200,
      await readFile(new URL("./dist" + file, import.meta.url)),
      file.endsWith(".js")
        ? "text/javascript"
        : file.endsWith(".css")
          ? "text/css"
          : "text/html; charset=utf-8",
    );
  } catch (e) {
    send(400, { error: safe(e) });
  }
});
app.listen(port, "127.0.0.1", () => {
  console.log("HyNote Token Lab  " + base);
  lab.run("恢复每日巡检", () => lab.resume()).catch(() => {});
  if (process.argv.includes("--open") && process.platform === "darwin")
    spawn("open", [base], { stdio: "ignore" });
});
setInterval(() => {
  if (pending && Date.now() >= pending.until) {
    pending = null;
    lab.log("授权", "授权窗口已过期", "err");
  }
  lab.tick().catch(() => {});
}, 500).unref();
