import {
  Client,
  type RequestMethod,
  ProtocolError,
  SSEClientTransport,
  StreamableHTTPClientTransport,
  UriTemplate,
  SdkErrorCode,
} from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { z } from "zod";
import { check, Notice, object, scrub } from "./common.js";
import { createRequire } from "node:module";
const pkg: { name: string; version: string } = createRequire(import.meta.url)(
  "#manifest",
);

const catalogMethods = [
  ["tools", "tools/list", "tools"],
  ["resources", "resources/list", "resources"],
  ["resources", "resources/templates/list", "resourceTemplates"],
  ["prompts", "prompts/list", "prompts"],
] as const;
const standard = new Set<string>([
  ...catalogMethods.map(([, m]) => m),
  "tools/call",
  "resources/read",
  "resources/subscribe",
  "resources/unsubscribe",
  "prompts/get",
  "completion/complete",
  "logging/setLevel",
  "ping",
  "server/discover",
]);
const RAW_RESULT = z.looseObject({});
const maxBytes = 10 * 1024 * 1024;

function bounded(response: Response) {
  if (
    !response.body ||
    response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ===
      "text/event-stream"
  )
    return response;
  let size = 0;
  const stream = response.body.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > maxBytes) throw new Notice("Response exceeds 10 MiB.");
        controller.enqueue(chunk);
      },
    }),
  );
  return new Response(stream, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

function describeError(error: unknown, status?: number, cancelled?: boolean) {
  const problem = object(error) ? error : {};
  if (cancelled) return { code: "CANCELLED", message: "Request cancelled." };
  if (
    problem.code === SdkErrorCode.RequestTimeout ||
    problem.name === "TimeoutError"
  )
    return { code: "TIMEOUT", message: "Request timed out." };
  if (status !== undefined && status >= 400) {
    const hint: string | undefined = (
      {
        401: "Check your token or sign in again.",
        403: "Check scopes and server permissions.",
        404: "Check the endpoint or reconnect.",
        405: "Check the transport and endpoint.",
        429: "Rate limited. Try again later.",
      } as Record<number, string>
    )[status];
    return {
      code: status,
      message: "HTTP " + status + (hint ? " · " + hint : ""),
    };
  }
  if (error instanceof Notice)
    return { code: "INVALID_REQUEST", message: error.message };
  if (problem.code === SdkErrorCode.MethodNotSupportedByProtocolVersion)
    return {
      code: problem.code,
      message: "Method unavailable in this negotiated protocol version.",
    };
  if (problem.code === SdkErrorCode.InvalidResult)
    return {
      code: problem.code,
      message: "Invalid MCP result. Inspect the response.",
    };
  if (problem.code === SdkErrorCode.ConnectionClosed)
    return {
      code: problem.code,
      message: "Connection closed. Reconnect to continue.",
    };
  if (problem.code === "ENOENT")
    return {
      code: "ENOENT",
      message: "Local command or working directory not found.",
    };
  return {
    code:
      typeof problem.code === "number" || typeof problem.code === "string"
        ? problem.code
        : "TRANSPORT_ERROR",
    message: "MCP request failed. Check the server, URL and transport.",
  };
}

export function expandTemplate(
  template: string,
  values: Record<string, unknown>,
) {
  check(
    typeof template === "string" && object(values),
    "Expected a URI template and variables.",
  );
  try {
    const uri = new UriTemplate(template);
    return uri.expand(values as Parameters<UriTemplate["expand"]>[0]);
  } catch {
    throw new Notice("Invalid URI template or variables.");
  }
}

export interface ContentBlock {
  type?: string;
  text?: string;
  data?: string;
  mimeType?: string;
  blob?: string;
  resource?: ContentBlock;
  uri?: string;
  name?: string;
}
export interface WireResult extends Record<string, unknown> {
  structuredContent?: Record<string, unknown>;
  completion?: { values: string[] };
  content?: ContentBlock[];
  contents?: ContentBlock[];
  messages?: { role?: string; content: ContentBlock }[];
}
interface ActiveRequest {
  controller: AbortController;
  timeout: number;
  method: string;
  status?: number;
  request?: {
    id?: number | string;
    method: string;
    params?: { _meta?: Record<string, unknown>; [key: string]: unknown };
  };
  response?: {
    id?: number | string;
    result?: WireResult;
    error?: { code: number; message: string };
  };
  progress?: { progress: number; total?: number; message?: string };
}
type CatalogItem = {
  name?: string;
  description?: string;
  uri?: string;
  uriTemplate?: string;
  variables?: string[];
  inputSchema?: import("./ui/forms.js").ObjectSchema;
  [key: string]: unknown;
};
export interface Catalog {
  tools: CatalogItem[];
  resources: CatalogItem[];
  prompts: CatalogItem[];
  resourceTemplates: CatalogItem[];
  warnings: { method: string; message: string }[];
}
export class McpSession {
  config: {
    resource: string;
    transport: string;
    demo?: boolean;
    protocol?: "auto" | "modern" | "legacy";
    at?: string | null;
    rt?: string | null;
    headers?: Record<string, string>;
    auth?: string;
  };
  profile?: ConstructorParameters<typeof StdioClientTransport>[0];
  events: { id: number; time: number; method: string; params: unknown }[];
  counter: number;
  online: boolean;
  closed = false;
  info: {
    server?: ReturnType<Client["getServerVersion"]>;
    capabilities: ReturnType<Client["getServerCapabilities"]>;
    protocol?: string;
    era?: string;
    instructions?: string;
  } | null;
  active: ActiveRequest | null;
  handshake: {
    id?: string | number;
    method?: string;
    params?: { _meta?: Record<string, unknown>; [key: string]: unknown };
  }[];
  status?: number;
  connectSignal?: AbortSignal;
  client!: Client;
  channel!: ReturnType<McpSession["transport"]>;
  onProgress?: (update: NonNullable<ActiveRequest["progress"]>) => void;
  constructor(session: McpSession["config"], profile?: McpSession["profile"]) {
    this.config = session;
    this.profile = profile;
    this.events = [];
    this.counter = 0;
    this.online = false;
    this.info = null;
    this.active = null;
    this.handshake = [];
  }

  clean<T>(value: T, options?: { keys?: boolean }): T {
    const s = this.config;
    const query =
      s.transport !== "stdio" ? new URL(s.resource).searchParams : null;
    return scrub(
      value,
      [
        s.at,
        s.rt,
        ...Object.values(s.headers || {}),
        ...Object.values(s.headers || {}).map((value) => value.trim()),
        ...Object.values(this.profile?.env || {}),
        ...Array.from(query?.values() || []).flatMap((v) => [
          v,
          encodeURIComponent(v),
        ]),
      ],
      options,
    );
  }

  event(method: string, params: unknown) {
    const raw = JSON.stringify(this.clean(params ?? {}));
    const data =
      raw.length > 4096
        ? { truncated: true, preview: raw.slice(0, 4096) }
        : params;
    this.events.unshift(
      this.clean({
        id: ++this.counter,
        time: Date.now(),
        method: method.slice(0, 160),
        params: data,
      }),
    );
    if (this.events.length > 80) this.events.pop();
  }

  transport() {
    const s = this.config;
    if (s.transport === "stdio") {
      check(this.profile, "Missing stdio profile.");
      return new StdioClientTransport(this.profile);
    }
    const url = new URL(s.resource);
    const fetchMcp = async (target: string | URL, init: RequestInit = {}) => {
      const dest = new URL(target);
      check(
        dest.origin === url.origin &&
          !dest.username &&
          !dest.password &&
          (s.transport === "sse" || dest.href === url.href),
        "MCP address changed.",
      );
      const headers = new Headers(init.headers);
      for (const [name, value] of Object.entries(s.headers || {}))
        headers.set(name, value);
      if (this.config.at)
        headers.set("authorization", "Bearer " + this.config.at);
      // The SDK sends cancellation as a separate legacy POST. It must not
      // inherit the very signal that stopped the original request, nor take
      // over the HTTP status of another in-flight method.
      const payload =
        init.method === "POST" ? JSON.parse(init.body as string) : null;
      const active =
        this.active &&
        payload?.method === this.active.method &&
        payload.id === this.active.request?.id
          ? this.active
          : null;
      const timer =
        init.method === "GET" || !init.method
          ? null
          : AbortSignal.timeout(
              init.method === "DELETE"
                ? 2500
                : (active?.timeout || 15000) + 500,
            );
      const signals = [
        init.signal,
        timer,
        this.connectSignal,
        init.method === "POST" && active?.controller.signal,
      ].filter((s): s is AbortSignal => !!s);
      const response = await fetch(dest, {
        ...init,
        headers,
        redirect: "error",
        signal: AbortSignal.any(signals),
      });
      if (
        active ||
        (!this.online && (init.method === "POST" || s.transport === "sse"))
      ) {
        this.status = response.status;
        if (active) active.status = response.status;
      }
      const limited = bounded(response);
      // Some older endpoints carry a JSON-RPC error on HTTP 4xx. The SDK
      // reports these as HTTP failures. Keep a matching envelope for inspection.
      if (
        active &&
        !limited.ok &&
        payload.id !== undefined &&
        limited.headers.get("content-type")?.includes("application/json")
      ) {
        const body = await limited
          .clone()
          .json()
          .catch(() => null);
        if (
          body?.jsonrpc === "2.0" &&
          body.id === payload.id &&
          Number.isInteger(body.error?.code) &&
          typeof body.error?.message === "string"
        )
          active.response = body;
      }
      return limited;
    };
    const Transport =
      s.transport === "sse"
        ? SSEClientTransport
        : StreamableHTTPClientTransport;
    return new Transport(url, { fetch: fetchMcp });
  }

  async open({ timeout = 20000 } = {}) {
    const mode =
      this.config.transport === "sse"
        ? "legacy"
        : this.config.protocol === "modern"
          ? { pin: "2026-07-28" }
          : this.config.protocol || "auto";
    const client = new Client(
      { name: pkg.name, version: pkg.version },
      {
        versionNegotiation: {
          mode,
          probe: {
            timeoutMs: Math.min(
              timeout,
              this.config.transport === "stdio" ? 3000 : 12000,
            ),
          },
        },
        logger: {},
      },
    );
    this.client = client;
    const transport = this.transport();
    this.channel = transport;
    // Capture the message after the SDK adds IDs, progress and version metadata.
    const sender: Pick<StreamableHTTPClientTransport, "send"> = transport;
    const send = sender.send.bind(sender);
    transport.send = (message, opts) => {
      if (Array.isArray(message) || !("method" in message))
        return send(message, opts);
      if (this.active && message.method === this.active.method) {
        if (this.active.controller.signal.aborted)
          return Promise.reject(new Notice("Request cancelled."));
        this.active.request = message;
      }
      if (!this.online && message.method)
        this.handshake.push(this.clean(message));
      return send(message, opts);
    };
    transport.onmessage = (message) => {
      if (!this.online && "id" in message && !("method" in message))
        this.handshake.push(this.clean(message));
      if ("method" in message && message.method && !("id" in message))
        this.event(message.method, message.params);
      if (
        this.active?.request &&
        "id" in message &&
        this.active.request.id === message.id &&
        !("method" in message)
      )
        this.active.response = message;
    };
    client.onclose = () => {
      this.online = false;
    };
    client.onerror = () => {}; // The caller receives typed failures. Never print raw peer data.
    const controller = new AbortController();
    this.connectSignal = controller.signal;
    let timer;
    try {
      await Promise.race([
        client.connect(transport, { timeout: Math.min(15000, timeout) }),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            const failure = new DOMException(
              "MCP connection timed out.",
              "TimeoutError",
            );
            reject(failure);
            controller.abort(failure);
          }, timeout);
        }),
      ]);
      this.online = true;
      const info = this.clean({
        server: client.getServerVersion(),
        capabilities: client.getServerCapabilities() || {},
        protocol: client.getNegotiatedProtocolVersion(),
        era: client.getProtocolEra(),
        instructions: client.getInstructions(),
      });
      this.info = info;
      return info;
    } catch (e) {
      const err = describeError(e, this.status);
      await this.close();
      throw Object.assign(new Notice(err.message), {
        code: e instanceof ProtocolError ? e.code : err.code,
        rpc: e instanceof ProtocolError,
      });
    } finally {
      this.connectSignal = undefined;
      clearTimeout(timer);
    }
  }

  async close() {
    if (this.closed) return;
    this.cancel();
    if (this.channel && "sessionId" in this.channel && this.channel.sessionId)
      await this.channel.terminateSession().catch(() => {});
    if (this.client?.transport) await this.client.close().catch(() => {});
    else if (this.channel && !this.closed)
      await this.channel.close().catch(() => {});
    this.closed = true;
    this.online = false;
  }

  cancel() {
    if (this.active) this.active.controller.abort();
  }

  async execute(
    {
      method,
      params = {},
      timeout = 30000,
      notification = false,
      progress = true,
    }: {
      method: string;
      params?: Record<string, unknown>;
      timeout?: number;
      notification?: boolean;
      progress?: boolean;
    },
    { raw = false } = {},
  ) {
    check(this.online, "Connection closed. Reconnect to continue.");
    check(!this.active, "Another request is in progress.");
    check(
      typeof method === "string" &&
        /^[^\s\x00-\x1f]{1,256}$/.test(method) &&
        !method.startsWith("rpc."),
      "Enter a valid method.",
    );
    check(
      !["initialize", "notifications/initialized"].includes(method),
      "Reconnect to repeat initialization.",
    );
    check(object(params), "Parameters must be a JSON object.");
    check(
      Number.isInteger(timeout) && timeout >= 1000 && timeout <= 300000,
      "Timeout must be between 1 and 300 seconds.",
    );
    check(
      typeof notification === "boolean" &&
        (!notification || method.startsWith("notifications/")),
      "Use a notifications/ method.",
    );
    const start = performance.now();
    const active: ActiveRequest = {
      controller: new AbortController(),
      timeout,
      method,
    };
    this.active = active;
    let error,
      kind = "success";
    try {
      const opts: NonNullable<Parameters<Client["request"]>[2]> = {
        timeout,
        signal: active.controller.signal,
        allowInputRequired: true,
      };
      if (progress && method === "tools/call")
        opts.onprogress = (update) => {
          active.progress = this.clean({
            progress: update.progress,
            total: update.total,
            message:
              typeof update.message === "string"
                ? update.message.slice(0, 256)
                : undefined,
          });
          this.onProgress?.(active.progress);
        };
      const req = { method, params };
      if (notification) {
        await this.client.notification(req);
      } else {
        // Spec methods use the SDK's result validators. Extensions keep extra fields.
        const result: unknown = standard.has(method)
          ? await this.client.request(
              { ...req, method: method as RequestMethod },
              opts,
            )
          : await this.client.request(req, RAW_RESULT, opts);
        if (object(result) && result.isError) kind = "tool_error";
        if (object(result) && result.resultType === "input_required")
          kind = "input_required";
      }
    } catch (e) {
      error =
        active.response?.error ||
        describeError(e, active.status, active.controller.signal.aborted);
      kind = active.response?.error
        ? "rpc_error"
        : active.controller.signal.aborted
          ? "cancelled"
          : error.code === "TIMEOUT"
            ? "timeout"
            : "error";
    } finally {
      this.active = null;
    }
    // Keep wire values intact for assertions, cursor handling and validation.
    // Browser requests cannot set the separate, internal raw option.
    const report = {
      time: Date.now(),
      duration: Math.round(performance.now() - start),
      http: active.status,
      request: active.request,
      response: active.response,
      error,
    };
    return { kind, ...(raw ? report : this.clean(report)) };
  }

  async catalog({
    only,
    timeout = 15000,
    strict = false,
    raw = false,
  }: {
    only?: string;
    timeout?: number;
    strict?: boolean;
    raw?: boolean;
  } = {}) {
    const result: Catalog = {
      tools: [],
      resources: [],
      resourceTemplates: [],
      prompts: [],
      warnings: [],
    };
    for (const [capability, method, key] of catalogMethods) {
      if (only && key !== only) continue;
      if (!this.info?.capabilities?.[capability]) continue;
      const seen = new Set();
      let cursor;
      do {
        const call = await this.execute(
          {
            method,
            params: cursor === undefined ? {} : { cursor },
            timeout,
          },
          { raw: true },
        );
        if (call.kind === "cancelled") throw new Notice("Request cancelled.");
        const page = call.response?.result;
        if (call.kind !== "success" || !Array.isArray(page?.[key])) {
          if (strict)
            throw Object.assign(new Notice("Catalog request failed."), {
              report: call,
            });
          result.warnings.push({
            method,
            message: call.error?.message || "Invalid list response.",
          });
          break;
        }
        if (strict && result[key].length + page[key].length > 10000)
          throw new Notice("Catalog exceeds the item limit.");
        for (const item of page[key]) {
          if (key === "resourceTemplates") {
            try {
              item.variables = new UriTemplate(item.uriTemplate).variableNames;
            } catch {
              item.variables = [];
            }
          }
          result[key].push(item);
        }
        cursor = page.nextCursor;
        if (cursor == null) break;
        if (
          seen.has(cursor) ||
          seen.size >= 99 ||
          result[key].length >= 10000
        ) {
          if (strict)
            throw new Notice(
              "Pagination stopped at a repeated cursor or catalog limit.",
            );
          result.warnings.push({
            method,
            message:
              "Pagination stopped at a repeated cursor or catalog limit.",
          });
          break;
        }
        seen.add(cursor);
      } while (true);
    }
    return raw ? result : this.clean(result);
  }
}

// Health probes only read metadata. Never run a user's tools automatically.
export async function probe(session: McpSession["config"]) {
  const mcp = new McpSession(session);
  try {
    const info = await mcp.open();
    check(info, "Missing handshake.");
    const method = info.capabilities?.tools
      ? "tools/list"
      : info.era === "modern"
        ? "server/discover"
        : "ping";
    const result = await mcp.execute({ method, timeout: 15000 });
    if (result.http === 401) return 401;
    check(result.kind === "success", "MCP probe failed · " + method);
    return 200;
  } catch (e) {
    if (mcp.status === 401) return 401;
    throw e;
  } finally {
    await mcp.close();
  }
}
