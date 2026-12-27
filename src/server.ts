import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dailyStore } from "./daily.js";
import { Lab } from "./lab.js";
import { demoServer } from "./demo.js";
import {
  check,
  Notice,
  object,
  random,
  safe,
  connectionOptions,
  displayResource,
} from "./common.js";
import { prepare, exchange, pair } from "./oauth.js";
import { McpSession, expandTemplate } from "./mcp.js";
import { loadProfiles } from "./profiles.js";

function keyring(port: number) {
  let entry: import("@napi-rs/keyring").AsyncEntry;
  async function key<T>(
    operation: (key: import("@napi-rs/keyring").AsyncEntry) => Promise<T>,
  ) {
    try {
      if (!entry) {
        const { AsyncEntry } = await import("@napi-rs/keyring");
        entry = new AsyncEntry("MCP Test Lab", "local-" + port);
      }
      return await operation(entry);
    } catch {
      throw new Notice("System keychain unavailable. Check permissions.");
    }
  }
  return {
    setPassword: (s: string) => key((entry) => entry.setPassword(s)),
    getPassword: () => key((entry) => entry.getPassword()),
    deleteCredential: () => key((entry) => entry.deleteCredential()),
  };
}

async function readBody(req: import("node:http").IncomingMessage) {
  check(
    req.headers["content-type"]?.split(";")[0].trim() === "application/json",
    "Expected application/json.",
  );
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Notice("Request exceeds 1 MiB.");
    chunks.push(chunk);
  }
  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Notice("Invalid JSON.");
  }
  check(object(data) && typeof data.action === "string", "Missing action.");
  return data as Action;
}

type Action = Record<string, unknown> & {
  action: string;
  resource?: string;
  confirm?: boolean;
  count?: number;
  lead?: number;
  interval?: number;
  mode?: string;
  dailyTime?: string;
  method?: string;
  params?: Record<string, unknown>;
  transport?: string;
  protocol?: "legacy" | "modern" | "auto";
  auth?: string;
};
type Profiles = Awaited<ReturnType<typeof loadProfiles>>;
type StartOptions = {
  port?: number;
  profiles?: Profiles;
  vault?: Lab["vault"];
  store?: Lab["store"];
};
export async function startLab({
  port = 0,
  profiles = new Map(),
  vault = undefined,
  store = null,
}: StartOptions = {}) {
  const lab = new Lab(vault ?? keyring(port), undefined, store);
  const demo = await demoServer();
  let base: string,
    callback: string,
    pending:
      (Awaited<ReturnType<typeof prepare>> & { persist: boolean }) | null,
    peer: McpSession | null,
    connectionId: string | null,
    connectionError: string | null;
  const state = () => {
    const view = lab.view();
    const c = peer?.config;
    return {
      ...view,
      callback,
      profiles: [...profiles.keys()],
      pending: !!pending,
      session:
        view.session ||
        (c
          ? {
              resource: displayResource(c),
              transport: c.transport,
              protocol: c.protocol,
              auth: c.auth,
              demo: c.demo,
            }
          : null),
      connectionId,
      online: !!peer?.online,
      info: peer?.info,
      connectionError,
      cancellable: !!peer?.active,
      progress: peer?.active?.progress,
      events: peer?.events || [],
    };
  };

  async function open(config: McpSession["config"]) {
    const mcp = new McpSession(
      config,
      config.transport === "stdio" ? profiles.get(config.resource) : undefined,
    );
    await mcp.open();
    peer = mcp;
    connectionId = random();
    connectionError = null;
  }

  async function attachOAuth() {
    // An issued grant remains available even when the MCP endpoint is down.
    connectionId = random();
    try {
      check(lab.session, "Missing OAuth session.");
      await open(lab.session);
    } catch (e) {
      connectionError = safe(e);
      lab.log("MCP", connectionError, "err");
    }
  }

  async function act(a: Action) {
    if (a.action === "cancel") {
      pending = null;
      return;
    }
    if (a.action === "connect" || a.action === "restore") {
      check(
        !lab.session && !pending && !peer,
        "Disconnect the current server first.",
      );
      if (a.action === "restore") {
        await lab.restore();
        return attachOAuth();
      }
      if (a.auth === "oauth") {
        check(
          !a.transport || a.transport === "http",
          "OAuth requires Streamable HTTP.",
        );
        check(a.demo || typeof a.resource === "string", "Missing resource.");
        const options = a.demo
          ? { resource: demo.origin + "/mcp", scope: "demo" }
          : { ...a, resource: a.resource! };
        const p = await prepare(options, callback, !!a.demo);
        pending = { ...p, persist: !a.demo && a.persist === true };
        return { url: p.url };
      }
      const config = a.demo
        ? {
            resource: demo.origin + "/demo",
            auth: "none",
            transport: "http",
            demo: true,
          }
        : connectionOptions(a, profiles);
      return open(config);
    }
    check(
      connectionId && a.connectionId === connectionId,
      "Connection changed. Refresh the page.",
    );
    if (a.action === "disconnect") {
      if (lab.session)
        await lab.disconnect({ forget: lab.persist && a.forget === true });
      await peer?.close();
      peer = null;
      connectionId = null;
      connectionError = null;
      return;
    }
    if (a.action === "reconnect") {
      const config = lab.session || peer?.config;
      check(config, "Missing connection.");
      await peer?.close();
      return open(config);
    }
    if (a.action === "saveSession") return lab.enablePersistence();
    if (a.action === "handshake") return { handshake: peer?.handshake || [] };
    if (a.action === "clearEvents") {
      if (peer) peer.events = [];
      return;
    }
    if (a.action === "catalog" || a.action === "request") {
      check(peer?.online, "Connection closed. Reconnect to continue.");
      if (lab.session) peer.config = lab.session;
      if (a.action === "catalog") return { catalog: await peer.catalog() };
      let params = a.params;
      if (a.template !== undefined) {
        check(
          a.method === "resources/read" &&
            typeof a.template === "string" &&
            object(a.params),
          "URI templates require resources/read.",
        );
        params = { uri: expandTemplate(a.template, a.params) };
      }
      check(typeof a.method === "string", "Missing method.");
      return { report: await peer.execute({ ...a, method: a.method, params }) };
    }
    check(
      [
        "policy",
        "refresh",
        "dailyCheck",
        "probe",
        "chain",
        "race",
        "replay",
      ].includes(a.action),
      "Unknown action.",
    );
    return lab.action(a.action, a);
  }

  const app = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:",
    );
    const send = (status: number, data: unknown, type = "application/json") => {
      const output = type === "application/json" ? JSON.stringify(data) : data;
      res.writeHead(status, { "Content-Type": type });
      res.end(output);
    };
    if (!base || req.headers.host !== new URL(base).host) return send(403, {});
    try {
      const url = new URL(req.url ?? "/", base);
      if (url.origin !== base) return send(403, {});
      const path = url.pathname;
      if (req.method === "GET" && path === "/callback") {
        const p = pending;
        check(
          p && url.searchParams.get("state") === p.state,
          "Invalid OAuth state.",
        );
        pending = null;
        try {
          await lab.run("OAuth", async () => {
            check(Date.now() < p.until, "Authorization expired.");
            const code = url.searchParams.get("code");
            check(code, "Authorization cancelled or denied.");
            const iss = url.searchParams.get("iss");
            check(!iss || iss === p.config.issuer, "OAuth issuer mismatch.");
            const session = pair(p.config, await exchange(p, code));
            await lab.connect(session);
            await attachOAuth();
            if (p.persist) await lab.enablePersistence();
          });
        } catch {
          /* The sanitized failure is shown in the OAuth log. */
        }
        res.writeHead(303, { location: "/" });
        return res.end();
      }
      if (path.startsWith("/api/")) {
        if (
          req.headers["x-mcp-lab"] !== "1" ||
          (req.headers.origin && req.headers.origin !== base) ||
          (req.method === "POST" && req.headers.origin !== base)
        )
          return send(403, {});
        if (path === "/api/state" && req.method === "GET")
          return send(200, state());
        if (path === "/api/action" && req.method === "POST") {
          const a = await readBody(req);
          if (a.action === "cancelRequest") {
            check(
              connectionId && a.connectionId === connectionId,
              "Connection changed. Refresh the page.",
            );
            peer?.cancel();
            return send(200, state());
          }
          const oauth = new Set<unknown>([
            "policy",
            "refresh",
            "dailyCheck",
            "probe",
            "race",
            "chain",
            "replay",
            "restore",
            "saveSession",
          ]).has(a.action);
          const extra = await lab.run(
            "OAuth",
            async () => {
              const current = peer;
              const cancel = () => {
                if (!res.writableEnded) current?.cancel();
              };
              if (a.action === "request" || a.action === "catalog")
                res.on("close", cancel);
              try {
                return await act(a);
              } finally {
                res.off("close", cancel);
              }
            },
            oauth,
          );
          return send(200, { ...state(), ...extra });
        }
      }
      if (
        req.method !== "GET" ||
        (path !== "/" &&
          path !== "/lab.svg" &&
          path !== "/third-party-licenses.txt" &&
          !/^\/assets\/[\w.-]+\.(js|css|woff2)$/.test(path))
      )
        return send(404, {});
      const file = path === "/" ? "/index.html" : path;
      const type = {
        js: "text/javascript",
        css: "text/css",
        svg: "image/svg+xml",
        txt: "text/plain; charset=utf-8",
        html: "text/html; charset=utf-8",
        woff2: "font/woff2",
      }[file.split(".").pop() ?? ""];
      return send(
        200,
        await readFile(new URL("../../dist" + file, import.meta.url)),
        type,
      );
    } catch (e) {
      if (e instanceof Error && "code" in e && e.code === "ENOENT")
        return send(404, {});
      return send(
        e instanceof Error && e.message === "Request exceeds 1 MiB."
          ? 413
          : 400,
        {
          error: safe(e),
        },
      );
    }
  });
  try {
    await new Promise((resolve, reject) => {
      app.once("error", reject);
      app.listen(port, "127.0.0.1", () => resolve(undefined));
    });
  } catch (e) {
    demo.server.close();
    throw e;
  }
  base =
    "http://127.0.0.1:" +
    (app.address() as import("node:net").AddressInfo).port;
  callback = base + "/callback";
  await lab
    .run("OAuth", async () => {
      await lab.resume();
      if (lab.session) await attachOAuth();
    })
    .catch(() => {});
  const timer = setInterval(() => {
    if (pending && Date.now() >= pending.until) {
      pending = null;
      lab.log("OAuth", "Authorization expired.", "err");
    }
    lab.tick().catch(() => {});
  }, 500);
  timer.unref();
  return {
    base,
    async close() {
      clearInterval(timer);
      app.close();
      app.closeAllConnections();
      await peer?.close();
      demo.server.close();
      demo.server.closeAllConnections();
    },
  };
}

function openInBrowser(url: string) {
  const [command, ...args] =
    process.platform === "darwin"
      ? ["open", url]
      : process.platform === "win32"
        ? ["rundll32.exe", "url.dll,FileProtocolHandler", url]
        : ["xdg-open", url];
  const child = spawn(command, args, { stdio: "ignore", detached: true });
  child.once("error", () => console.log("Open this URL in a browser: " + url));
  child.unref();
}

export async function launch({
  port,
  profiles,
  stateDir,
  open = false,
}: {
  port: number;
  profiles: Profiles;
  stateDir: string;
  open?: boolean;
}) {
  check(
    Number.isInteger(port) && port > 0 && port < 65536,
    "Choose a port from 1 to 65535.",
  );
  const app = await startLab({
    port,
    profiles,
    store: dailyStore(join(stateDir, port + ".json")),
  });
  console.log("MCP Test Lab  " + app.base);
  console.log("Ctrl+C to stop");
  if (open) openInBrowser(app.base);
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, async () => {
      await app.close();
      process.exit(0);
    });
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  await launch({
    port: Number(process.env.PORT || 47831),
    profiles: await loadProfiles(
      process.env.MCP_LAB_CONFIG ||
        fileURLToPath(new URL("../../servers.local.json", import.meta.url)),
    ),
    stateDir: fileURLToPath(new URL("../../.state/", import.meta.url)),
    open: process.argv.includes("--open"),
  });
}
