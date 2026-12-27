import { useEffect, useRef, useState } from "react";
import {
  AlignLeft,
  ArrowUpRight,
  Clock3,
  FileJson,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  TriangleAlert,
} from "lucide-react";
import { Arguments } from "./Arguments.js";
import { Response } from "./Response.js";
import {
  buildSchema,
  defaults,
  fieldsFromObject,
  parseFields,
  validate,
} from "./forms.js";
import {
  CodeBox,
  IconButton,
  Modal,
  Notice,
  Segments,
  Spinner,
  isObject,
  pretty,
  readObject,
  useLab,
} from "./shared.js";

import type { WorkspaceItem } from "./Workspace.js";
import type { ExecutionReport } from "./forms.js";
type CallInput = Parameters<import("../mcp.js").McpSession["execute"]>[0] & {
  template?: string;
};
function makeParams(item: WorkspaceItem, args: Record<string, unknown>) {
  if (item.group === "tools" || item.group === "prompts")
    return { name: item.name, arguments: args };
  return args;
}

export function Request({
  item,
  save,
  previous,
}: {
  item: WorkspaceItem;
  save: (value: ExecutionReport) => void;
  previous?: ExecutionReport;
}) {
  const { t, act, locked, loading, data, msg } = useLab();
  const rpc = item.group === "protocol";
  const tool = item.group === "tools";
  const schema = rpc ? {} : buildSchema(item);
  const properties = schema?.properties || {};
  const [mode, setMode] = useState<"json" | "form">(
    rpc ||
      (!Object.keys(properties).length &&
        (schema?.$ref || schema?.anyOf || schema?.oneOf))
      ? "json"
      : "form",
  );
  const [fields, setFields] = useState(() => (rpc ? {} : defaults(schema)));
  const [raw, setRaw] = useState(() => pretty(rpc ? item.payload : {}));
  const [checked, setChecked] = useState(true);
  const [notification, setNotification] = useState(!!item.notification);
  const [progress, setProgress] = useState(item.progress !== false);
  const [timeout, setTimeoutValue] = useState<string | number>(
    (item.timeout || 30000) / 1000,
  );
  const [report, setReport] = useState<ExecutionReport | null | undefined>(
    previous,
  );
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [confirm, setConfirm] = useState<CallInput | null>(null);
  const [showSchema, setShowSchema] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const running = loading === "request";
  const busy = locked || checking;
  const destructive = tool && item.annotations?.destructiveHint === true;
  const reset = () => {
    setFields(rpc ? {} : defaults(schema));
    setRaw(
      pretty(rpc ? item.payload : parseFields(properties, defaults(schema))),
    );
    setError("");
    setReport(null);
  };
  function switchMode(next: "form" | "json") {
    if (next === mode) return;
    setError("");
    try {
      if (next === "json") setRaw(pretty(parseFields(properties, fields)));
      else {
        const args = readObject(raw, t);
        if (Object.keys(args).some((key) => !Object.hasOwn(properties, key)))
          throw Error(
            t(
              "Extra fields cannot be represented in the form. Keep using JSON or remove them.",
              "表单无法表示额外字段，请继续使用 JSON 或移除它们。",
            ),
          );
        const nextFields = fieldsFromObject(properties, args);
        if (pretty(parseFields(properties, nextFields)) !== pretty(args))
          throw Error(
            t(
              "This value needs the JSON editor.",
              "此参数需要在 JSON 中编辑。",
            ),
          );
        setFields(nextFields);
      }
      setMode(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  async function send(request: CallInput) {
    setConfirm(null);
    const response = await act("request", request);
    if (!response?.report) return;
    const result: ExecutionReport = {
      ...response.report,
      timeout: request.timeout,
      progress: request.progress,
    };
    if (tool && result.kind === "success" && item.outputSchema) {
      const out = result.response?.result?.structuredContent;
      result.outputIssue =
        out === undefined
          ? t("Missing structuredContent.", "缺少 structuredContent。")
          : await validate(item.outputSchema, out);
      if (result.outputIssue) result.kind = "schema_error";
    }
    setReport(result);
    save(result);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlight.current || busy || !data.online) return;
    inFlight.current = true;
    setChecking(true);
    setError("");
    try {
      let request: CallInput;
      if (rpc) {
        const body = readObject(raw, t);
        const params = body.params ?? {};
        if (
          typeof body.method !== "string" ||
          !body.method.trim() ||
          !isObject(params)
        )
          throw Error(
            t(
              "Supply a method and a params object.",
              "请输入 method 字符串和 params 对象。",
            ),
          );
        request = {
          method: body.method,
          params,
          notification,
        };
      } else {
        const args =
          mode === "json"
            ? readObject(raw, t)
            : parseFields(properties, fields);
        if (checked) {
          const issue = await validate(schema, args);
          if (issue) throw Error(issue);
        }
        if (!item.method) throw new Error("Missing MCP method.");
        request = { method: item.method, params: makeParams(item, args) };
        if (item.group === "resourceTemplates")
          request.template = item.uriTemplate;
      }
      request.timeout = Number(timeout) * 1000;
      request.progress = progress;
      if (
        !Number.isInteger(request.timeout) ||
        request.timeout < 1000 ||
        request.timeout > 300000
      )
        throw Error(
          t("Choose a timeout of 1–300 seconds.", "超时范围为 1–300 秒。"),
        );
      if (!mounted.current) return;
      if (
        destructive ||
        (tool &&
          !data.session?.demo &&
          item.annotations?.readOnlyHint !== true) ||
        (rpc &&
          !data.session?.demo &&
          (request.method === "tools/call" ||
            !item.preset ||
            request.method !== item.payload?.method))
      )
        setConfirm(request);
      else await send(request);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
      inFlight.current = false;
    }
  }
  const action = tool
    ? t("Run tool", "运行工具")
    : rpc
      ? t("Send request", "发送请求")
      : item.group === "prompts"
        ? t("Get prompt", "获取提示词")
        : t("Read resource", "读取资源");
  const description =
    typeof item.description === "string" ? item.description : "";
  return (
    <div className="request-space">
      <div className="item-heading">
        <div className="row title-line">
          <h1>{item.name}</h1>
          {!rpc && <code className="method">{item.method}</code>}
          {tool && item.annotations?.readOnlyHint === true && (
            <span
              className="tag good"
              title={t("Hint reported by the server", "由服务端声明，仅供参考")}
            >
              <ShieldCheck />
              {t("Read only", "只读")}
            </span>
          )}
          {destructive && (
            <span className="tag amber">
              <TriangleAlert />
              {t("Destructive", "破坏性操作")}
            </span>
          )}
        </div>
        {description && (
          <p>{data.session?.demo ? msg(description) : description}</p>
        )}
        {item.uriTemplate && <code>{item.uriTemplate}</code>}
      </div>
      <div className="split">
        <form
          className="panel request"
          onSubmit={submit}
          noValidate
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.requestSubmit();
            }
          }}
        >
          <div className="panel-title row between">
            <h2>
              <ArrowUpRight />
              {t("Request", "请求")}
            </h2>
            <div className="row tight">
              {!rpc && (
                <button
                  type="button"
                  className="link subtle compact"
                  onClick={() => setShowSchema(true)}
                >
                  <FileJson />
                  Schema
                </button>
              )}
              <IconButton
                label={t("Reset input", "重置参数")}
                onClick={reset}
                disabled={busy}
              >
                <RotateCcw />
              </IconButton>
            </div>
          </div>
          <div className="panel-tabs row between">
            {rpc ? (
              <strong>JSON-RPC 2.0</strong>
            ) : (
              <Segments
                label={t("Input mode", "输入模式")}
                style="flat"
                value={mode}
                onChange={switchMode}
                options={[
                  ["form", t("Form", "表单")],
                  ["json", "JSON"],
                ]}
              />
            )}
            {mode === "json" ? (
              <button
                type="button"
                className="link subtle compact"
                onClick={() => {
                  try {
                    setRaw(pretty(readObject(raw, t)));
                    setError("");
                  } catch (e) {
                    setError(e instanceof Error ? e.message : String(e));
                  }
                }}
              >
                <AlignLeft />
                {t("Format", "格式化")}
              </button>
            ) : (
              <small>
                <span className="required">*</span> {t("Required", "必填")}
              </small>
            )}
          </div>
          <div className="panel-body editor">
            {mode === "form" ? (
              <Arguments schema={schema} values={fields} onChange={setFields} />
            ) : (
              <textarea
                spellCheck="false"
                className="json-editor"
                aria-label={rpc ? "JSON-RPC" : "JSON"}
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                rows={14}
              />
            )}
            {rpc && (
              <p className="hint">
                {t(
                  "The SDK assigns the request ID and protocol metadata.",
                  "请求 ID 与协议元数据由 SDK 填写。",
                )}
              </p>
            )}
            {error && <Notice onClose={() => setError("")}>{error}</Notice>}
          </div>
          <div className="sendbar">
            <div className="row between wrap">
              {rpc ? (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={notification}
                    onChange={(e) => setNotification(e.target.checked)}
                  />
                  {t("Notification", "发送通知")}
                </label>
              ) : (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setChecked(e.target.checked)}
                  />
                  {t("Validate input", "校验参数")}
                </label>
              )}
              <label className="row timeout">
                <Clock3 />
                {t("Timeout", "超时")}
                <input
                  type="number"
                  min="1"
                  max="300"
                  aria-label={t("Timeout (s)", "超时（秒）")}
                  value={timeout}
                  onChange={(e) => setTimeoutValue(e.target.value)}
                />
                s
              </label>
            </div>
            {rpc && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={progress}
                  onChange={(e) => setProgress(e.target.checked)}
                />
                {t("Request progress for tool calls", "请求工具调用进度")}
              </label>
            )}
            {running ? (
              <button
                type="button"
                className="wide danger"
                onClick={() => act("cancelRequest")}
              >
                <Square />
                {t("Cancel request", "取消请求")}
              </button>
            ) : (
              <button
                type="submit"
                aria-keyshortcuts="Control+Enter Meta+Enter"
                className="primary wide"
                disabled={busy || !data.online}
              >
                {checking ? <Spinner /> : tool ? <Play /> : <Send />}
                {action}
                <kbd aria-hidden="true">
                  {navigator.platform.includes("Mac") ? "⌘" : "Ctrl"} ↵
                </kbd>
              </button>
            )}
          </div>
        </form>
        <Response report={report} running={running} />
      </div>
      {showSchema && (
        <Modal
          title={item.name + " · Schema"}
          close={() => setShowSchema(false)}
        >
          <CodeBox title="inputSchema" value={schema} />
          {!!item.outputSchema && (
            <CodeBox title="outputSchema" value={item.outputSchema} />
          )}
          {item.annotations && (
            <CodeBox title="annotations" value={item.annotations} />
          )}
        </Modal>
      )}
      {confirm && (
        <Modal
          title={t("Confirm request", "确认请求")}
          close={() => setConfirm(null)}
        >
          <p>
            {t(
              "This request may change data or trigger external actions. Review the target and arguments.",
              "请求可能改变数据或触发外部操作，请核对服务地址和参数。",
            )}
          </p>
          <CodeBox
            title={data.session?.resource ?? ""}
            value={{ method: confirm.method, params: confirm.params }}
          />
          <div className="row end">
            <button onClick={() => setConfirm(null)}>
              {t("Cancel", "取消")}
            </button>
            <button className="primary" onClick={() => send(confirm)}>
              {t("Send now", "确认发送")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
