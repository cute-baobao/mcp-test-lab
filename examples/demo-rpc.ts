import { setTimeout as delay } from "node:timers/promises";

const readOnly = { readOnlyHint: true, openWorldHint: false };
const number = { type: "number" };
const schema = (
  properties: Record<string, unknown>,
  required: string[] = [],
) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const tools = [
  {
    name: "calculate",
    title: "Calculator",
    description:
      "Run a calculation with two numbers. Division by zero returns a tool error.",
    annotations: readOnly,
    inputSchema: schema(
      {
        a: { ...number, default: 24, description: "Left operand" },
        operation: {
          type: "string",
          enum: ["add", "subtract", "multiply", "divide"],
          default: "add",
        },
        b: { ...number, default: 18, description: "Right operand" },
      },
      ["a", "operation", "b"],
    ),
    outputSchema: schema({ value: number }, ["value"]),
  },
  {
    name: "echo",
    description: "Return a message and optional JSON metadata.",
    annotations: readOnly,
    inputSchema: schema(
      {
        message: { type: "string", minLength: 1, default: "Hello, MCP!" },
        uppercase: { type: "boolean", default: false },
        tags: { type: "array", items: { type: "string" } },
        metadata: { type: "object", additionalProperties: true },
      },
      ["message"],
    ),
  },
  {
    name: "wait",
    description:
      "Emit progress updates while the server waits. Try cancelling a request.",
    annotations: readOnly,
    inputSchema: schema(
      { seconds: { type: "integer", minimum: 1, maximum: 30, default: 3 } },
      ["seconds"],
    ),
  },
  {
    name: "fail",
    description: "Return a deliberate tool-level error or JSON-RPC error.",
    annotations: readOnly,
    inputSchema: schema(
      { kind: { type: "string", enum: ["tool", "rpc"], default: "tool" } },
      ["kind"],
    ),
  },
];

const resource = {
  uri: "lab://guide",
  name: "guide",
  description: "Local demo quick start",
  mimeType: "text/plain",
};
const template = {
  uriTemplate: "lab://greetings/{name}",
  name: "greeting",
  description: "A greeting for a name",
  mimeType: "text/plain",
};
const prompts = [
  {
    name: "summarize",
    description: "Build a summary prompt without calling a model.",
    arguments: [
      { name: "text", description: "Text to summarize", required: true },
      { name: "language", description: "Language for the summary" },
    ],
  },
];
const serverInfo = { name: "lab-demo", version: "1.0.0" };
const capabilities = {
  tools: {},
  resources: { subscribe: true },
  prompts: {},
  completions: {},
  logging: {},
};
const text = (value: string) => ({ type: "text", text: value });
const toolError = (message: string) => ({
  isError: true,
  content: [text(message)],
});
const instructions =
  "This local sandbox uses synthetic data. Try calculate with 24 and 18.";

// Small, dependency-free reference peer for HTTP and stdio. All data is synthetic.
export function demoPeer({ modern = false } = {}) {
  const running = new Map<string | number, AbortController>();
  return async function reply(
    {
      method,
      id,
      params = {},
    }: {
      method: string;
      id?: number | string;
      params?: {
        name?: string;
        requestId?: string | number;
        protocolVersion?: string;
        uri?: string;
        cursor?: string;
        _meta?: { progressToken?: string | number };
        arguments?: Record<string, unknown>;
        argument?: { value?: string };
        [key: string]: unknown;
      };
    },
    emit: (message: Record<string, unknown>) => void = () => {},
  ): Promise<{
    id?: number | string;
    jsonrpc: string;
    result?: Record<string, unknown> & {
      structuredContent?: Record<string, unknown>;
      content?: { text: string; type: string }[];
    };
    error?: { code: number; message: string; data?: unknown };
  } | null> {
    if (method === "notifications/cancelled")
      if (params.requestId !== undefined)
        running.get(params.requestId)?.abort();
    if (id === undefined) return null;
    const envelope = { jsonrpc: "2.0", id };
    const error = (code: number, message: string) => ({
      ...envelope,
      error: { code, message },
    });
    const ok = (result: Record<string, unknown>) => ({
      ...envelope,
      result: modern
        ? {
            resultType: "complete",
            ...(method.endsWith("/list") ||
            method === "resources/read" ||
            method === "server/discover"
              ? { ttlMs: 0, cacheScope: "private" }
              : {}),
            ...result,
            _meta: { "io.modelcontextprotocol/serverInfo": serverInfo },
          }
        : result,
    });
    switch (method) {
      case "server/discover":
        return modern
          ? ok({
              supportedVersions: ["2026-07-28"],
              capabilities: { tools: {}, resources: {}, prompts: {} },
              instructions,
            })
          : error(-32601, "Legacy server");
      case "initialize":
        return modern
          ? error(-32601, "Use server/discover")
          : ok({
              protocolVersion: params.protocolVersion,
              serverInfo,
              capabilities,
              instructions,
            });
      case "ping":
      case "logging/setLevel":
      case "resources/unsubscribe":
        return ok({});
      case "resources/subscribe":
        emit({
          jsonrpc: "2.0",
          method: "notifications/resources/updated",
          params: { uri: params.uri },
        });
        return ok({});
      case "tools/list":
        if (params.cursor === undefined)
          return ok({ tools: tools.slice(0, 2), nextCursor: "page-2" });
        return params.cursor === "page-2"
          ? ok({ tools: tools.slice(2) })
          : error(-32602, "Unknown cursor");
      case "tools/call": {
        const args = params.arguments ?? {};
        switch (params.name) {
          case "calculate": {
            const { a, b, operation } = args;
            if (
              typeof a !== "number" ||
              typeof b !== "number" ||
              !Number.isFinite(a) ||
              !Number.isFinite(b)
            )
              return error(-32602, "Expected two numbers");
            const value = new Map([
              ["add", a + b],
              ["subtract", a - b],
              ["multiply", a * b],
              ["divide", a / b],
            ]).get(typeof operation === "string" ? operation : "");
            if (value === undefined) return error(-32602, "Invalid operation");
            if (!Number.isFinite(value))
              return ok(
                toolError(
                  "Cannot divide by zero or return a non-finite number.",
                ),
              );
            return ok({
              content: [text(String(value))],
              structuredContent: { value },
            });
          }
          case "echo": {
            if (!args.message || typeof args.message !== "string")
              return error(-32602, "Enter a message");
            const message = args.uppercase
              ? args.message.toUpperCase()
              : args.message;
            return ok({
              content: [text(message)],
              structuredContent: { ...args, message },
            });
          }
          case "wait": {
            if (
              typeof args.seconds !== "number" ||
              !Number.isInteger(args.seconds) ||
              args.seconds < 1 ||
              args.seconds > 30
            )
              return error(-32602, "Expected 1–30 seconds");
            const controller = new AbortController();
            running.set(id, controller);
            try {
              for (let i = 0; i < args.seconds; i++) {
                const progressToken = params._meta?.progressToken;
                if (progressToken !== undefined)
                  emit({
                    jsonrpc: "2.0",
                    method: "notifications/progress",
                    params: {
                      progressToken,
                      progress: i,
                      total: args.seconds,
                      message: "Waiting…",
                    },
                  });
                await delay(1000, null, { signal: controller.signal });
              }
            } catch {
              return error(-32800, "Cancelled");
            } finally {
              running.delete(id);
            }
            return ok({ content: [text("Finished waiting.")] });
          }
          case "fail":
            return args.kind === "rpc"
              ? error(-32602, "Example protocol error")
              : ok(toolError("Example tool error"));
          default:
            return error(-32602, "Unknown tool");
        }
      }
      case "resources/list":
        return ok({ resources: [resource] });
      case "resources/templates/list":
        return ok({ resourceTemplates: [template] });
      case "resources/read": {
        const { uri } = params;
        let body;
        if (uri === resource.uri)
          body =
            "Try calculate with 24 + 18, then use echo to test structured content.";
        else if (uri?.startsWith("lab://greetings/"))
          body =
            "Hello, " +
            decodeURIComponent(uri.slice("lab://greetings/".length)) +
            "!";
        else return error(-32002, "Resource not found");
        return ok({ contents: [{ uri, mimeType: "text/plain", text: body }] });
      }
      case "prompts/list":
        return ok({ prompts });
      case "prompts/get": {
        if (params.name !== "summarize" || !params.arguments?.text)
          return error(-32602, "Specify the text argument");
        return ok({
          messages: [
            {
              role: "user",
              content: text(
                "Summarize in " +
                  (params.arguments.language || "English") +
                  "\n\n" +
                  params.arguments.text,
              ),
            },
          ],
        });
      }
      case "completion/complete":
        return ok({
          completion: {
            values: ["English", "Chinese", "French"].filter((v) =>
              v
                .toLowerCase()
                .startsWith((params.argument?.value || "").toLowerCase()),
            ),
          },
        });
      default:
        return error(-32601, "Method not found");
    }
  };
}
