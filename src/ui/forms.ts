const json = (v: unknown) => JSON.stringify(v, null, 2);

export interface FieldSchema {
  type?: string | string[];
  enum?: unknown[];
  const?: unknown;
  default?: unknown;
  format?: string;
  examples?: string[];
  description?: string;
}
export function fieldType(s: FieldSchema) {
  if (Array.isArray(s.enum)) return "enum";
  if (s.type === "boolean") return "boolean";
  if (
    typeof s.type === "string" &&
    ["string", "number", "integer"].includes(s.type)
  )
    return s.type;
  return "json";
}
export function fieldValue(s: FieldSchema, value: unknown) {
  if (value === undefined) return undefined;
  if (fieldType(s) === "string" && typeof value === "string") return value;
  return json(value);
}

export function fieldsFromObject(
  properties: Record<string, FieldSchema>,
  values: Record<string, unknown>,
) {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      fieldValue(properties[key] ?? {}, value),
    ]),
  );
}
export function defaults(schema: { properties?: Record<string, FieldSchema> }) {
  const entries = Object.entries(schema.properties || {}).filter(
    ([, s]) => s && (s.const !== undefined || s.default !== undefined),
  );
  return fieldsFromObject(
    schema.properties ?? {},
    Object.fromEntries(
      entries.map(([name, s]) => [
        name,
        s.const !== undefined ? s.const : s.default,
      ]),
    ),
  );
}
export function parseFields(
  properties: Record<string, FieldSchema>,
  fields: Record<string, string | undefined>,
) {
  const entries = [];
  for (const [name, value] of Object.entries(fields)) {
    const s = properties[name] || {};
    const kind = fieldType(s);
    if (value === undefined || (kind !== "string" && value === "")) continue;
    if (kind === "string") entries.push([name, value]);
    else if (kind === "number" || kind === "integer") {
      const number = Number(value);
      if (!Number.isFinite(number)) throw Error(name + " · Expected a number.");
      entries.push([name, number]);
    } else {
      try {
        entries.push([name, JSON.parse(value)]);
      } catch {
        throw Error(name + " · Invalid JSON.");
      }
    }
  }
  return Object.fromEntries(entries);
}
export interface ObjectSchema {
  type?: string;
  properties?: Record<string, FieldSchema>;
  $ref?: string;
  anyOf?: unknown[];
  oneOf?: unknown[];
  required?: string[];
  additionalProperties?: boolean;
}
export interface SchemaItem {
  group: string;
  uri?: string;
  inputSchema?: ObjectSchema;
  variables?: string[];
  arguments?: { name: string; description?: string; required?: boolean }[];
}
export function buildSchema(item: SchemaItem): ObjectSchema {
  if (item.group === "tools") return item.inputSchema || { type: "object" };
  if (item.group === "resources")
    return {
      type: "object",
      properties: { uri: { type: "string", default: item.uri } },
      required: ["uri"],
    };
  const args =
    item.group === "resourceTemplates"
      ? (item.variables ?? []).map((name) => ({
          name,
          description: undefined,
          required: true,
        }))
      : item.arguments || [];
  return {
    type: "object",
    properties: Object.fromEntries(
      args.map((a) => [a.name, { type: "string", description: a.description }]),
    ),
    required: args.filter((a) => a.required).map((a) => a.name),
    additionalProperties: false,
  };
}

export function validate(schema: unknown, value: unknown) {
  return new Promise<string | null>((resolve) => {
    const worker = new Worker(new URL("./schema.worker.ts", import.meta.url), {
      type: "module",
    });
    const finish = (result: string | null) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(result);
    };
    const timer = setTimeout(
      () => finish("JSON Schema validation timed out."),
      2000,
    );
    worker.onmessage = (e) => finish(e.data);
    worker.onerror = () => finish("JSON Schema validator unavailable.");
    worker.postMessage({ schema, value });
  });
}

export type ExecutionReport = Awaited<
  ReturnType<import("../mcp.js").McpSession["execute"]>
> & {
  timeout?: number;
  progress?: boolean;
  outputIssue?: string | null;
};
export type SavedReport = ExecutionReport & { id: string; size: number };
export type Replay = {
  id: string;
  input: ReturnType<typeof forReplay>;
  report: SavedReport;
};
export type HistoryRow = {
  response?: unknown;
  request?: {
    method: string;
    params?: Record<string, unknown>;
    id?: number | string;
  };
  timeout?: number;
  progress?: boolean;
  kind: string;
  error?: { code?: number | string };
};
export function forReplay(report: HistoryRow) {
  if (!report.request) throw new Error("Missing request for replay.");
  const { method, params = {}, id } = report.request;
  const clean = structuredClone(params);
  if (clean._meta && typeof clean._meta === "object") {
    for (const key of [
      "progressToken",
      "io.modelcontextprotocol/protocolVersion",
      "io.modelcontextprotocol/clientInfo",
      "io.modelcontextprotocol/clientCapabilities",
    ])
      delete (clean._meta as Record<string, unknown>)[key];
    if (!Object.keys(clean._meta).length) delete clean._meta;
  }
  return {
    method,
    params: clean,
    ...(id === undefined ? { notification: true } : {}),
    ...(report.timeout ? { timeout: report.timeout } : {}),
    ...(report.progress === false ? { progress: false } : {}),
  };
}
export function asCases(rows: HistoryRow[]): {
  method: string;
  params: Record<string, unknown>;
  expect: { kind?: string; equals?: Record<string, unknown> };
}[] {
  return rows
    .filter((row) => row.request)
    .map((row) => ({
      ...forReplay(row),
      expect: {
        kind: ["tool_error", "rpc_error", "input_required"].includes(row.kind)
          ? row.kind
          : "success",
        ...(row.kind === "rpc_error" && row.error?.code !== undefined
          ? { equals: { "/error/code": row.error.code } }
          : {}),
      },
    }))
    .reverse();
}
