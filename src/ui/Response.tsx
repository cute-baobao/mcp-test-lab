import { useEffect, useState } from "react";
import { ArrowDownLeft, Clock3, Terminal } from "lucide-react";
import {
  Code,
  CopyButton,
  Notice,
  Segments,
  Spinner,
  Status,
  useLab,
} from "./shared.js";

import type { ContentBlock, WireResult } from "../mcp.js";
function Content({ block }: { block: ContentBlock }) {
  const { t } = useLab();
  if (!block || typeof block !== "object") return <Code value={block} />;
  if (block.type === "resource" && block.resource)
    return <Content block={block.resource} />;
  const data = block.data || block.blob;
  if (
    data &&
    typeof data === "string" &&
    /^image\/(jpeg|png|webp|gif|avif)$/.test(block.mimeType ?? "")
  )
    return (
      <img
        src={"data:" + block.mimeType + ";base64," + data}
        alt={
          typeof block.name === "string"
            ? block.name
            : t("Tool image", "工具图片")
        }
      />
    );
  if (
    data &&
    typeof data === "string" &&
    /^audio\/(mpeg|wav|ogg|webm|mp4|flac)$/.test(block.mimeType ?? "")
  )
    return (
      <audio controls src={"data:" + block.mimeType + ";base64," + data} />
    );
  if (typeof block.text === "string")
    return (
      <div className="text-block">
        {typeof block.uri === "string" && <small>{block.uri}</small>}
        <pre>{block.text}</pre>
      </div>
    );
  return <Code value={block} />;
}
function Preview({ result }: { result: WireResult }) {
  const { t } = useLab();
  const blocks = Array.isArray(result?.content)
    ? result.content
    : result?.contents;
  if (
    !Array.isArray(blocks) &&
    !Array.isArray(result?.messages) &&
    result?.structuredContent === undefined
  )
    return <Code value={result} />;
  return (
    <div className="preview">
      {result.structuredContent !== undefined && (
        <>
          <small>{t("Structured content", "结构化内容")}</small>
          <Code value={result.structuredContent} />
        </>
      )}
      {Array.isArray(blocks) && blocks.length > 0 && (
        <>
          <small>{t("Content", "内容")}</small>
          {blocks.map((block, i) => (
            <Content key={i} block={block} />
          ))}
        </>
      )}
      {Array.isArray(result.messages) &&
        result.messages.map((m, i) => (
          <div key={i}>
            {typeof m?.role === "string" && <small>{m.role}</small>}
            <Content block={m?.content} />
          </div>
        ))}
      {!blocks?.length &&
        !result?.messages?.length &&
        result.structuredContent === undefined && <Code value={result} />}
    </div>
  );
}
export function Response({
  report,
  running,
}: {
  report?: import("./forms.js").ExecutionReport | null;
  running: boolean;
}) {
  const { t, data, msg } = useLab();
  const [tab, set] = useState("preview");
  useEffect(() => set("preview"), [report]);
  const result = report?.response?.result;
  const content =
    tab === "request"
      ? report?.request
      : tab === "json"
        ? report?.response || report?.error
        : (result ?? report?.error);
  const progress = data.progress;
  return (
    <section className="response panel" aria-label={t("Response", "响应")}>
      <div className="panel-title row between">
        <h2>
          <ArrowDownLeft />
          {t("Response", "响应")}
        </h2>
        {report && !running && (
          <div className="row meta">
            <Status kind={report.kind} />
            {report.http && <small>HTTP {report.http}</small>}
            <small>
              <Clock3 />
              {report.duration} ms
            </small>
          </div>
        )}
      </div>
      {running ? (
        <div className="empty" role="status">
          <Spinner />
          <strong>{t("Waiting for response…", "等待服务响应…")}</strong>
          {progress && (
            <p>
              {progress.message} {progress.progress}
              {progress.total ? " / " + progress.total : ""}
            </p>
          )}
        </div>
      ) : !report ? (
        <div className="empty">
          <div className="response-art">
            <Terminal />
          </div>
          <strong>{t("Ready for a request", "等待发送请求")}</strong>
          <p>
            {t(
              "Run a request to see the response here.",
              "发送后在这里查看响应与耗时。",
            )}
          </p>
        </div>
      ) : (
        <>
          <div className="row between panel-tabs">
            <Segments
              label={t("Response view", "响应视图")}
              style="flat"
              options={[
                ["preview", t("Preview", "预览")],
                ["json", "JSON"],
                ["request", t("Request", "请求")],
              ]}
              value={tab}
              onChange={set}
            />
            {content !== undefined && (
              <CopyButton
                label={t("Copy displayed data", "复制当前数据")}
                value={content}
              />
            )}
          </div>
          <div className="panel-body result-body">
            {report.outputIssue && tab !== "request" && (
              <Notice>outputSchema · {report.outputIssue}</Notice>
            )}
            {tab === "preview" && report.error && (
              <Notice>
                {String(report.error.code)} ·{" "}
                {report.kind === "rpc_error"
                  ? report.error.message
                  : msg(report.error.message)}
              </Notice>
            )}
            {content === undefined ? (
              <p>
                {tab === "request"
                  ? t("No request was sent.", "未发出请求。")
                  : t("No response body.", "无响应正文。")}
              </p>
            ) : tab === "preview" && result !== undefined ? (
              <Preview result={result} />
            ) : (
              <Code value={content} lines />
            )}
          </div>
        </>
      )}
    </section>
  );
}
