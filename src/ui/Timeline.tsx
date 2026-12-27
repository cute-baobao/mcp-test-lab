import { useState } from "react";
import { ArrowUpRight, Download, History, Radio, Trash2 } from "lucide-react";
import { CodeBox, Status, time, useLab } from "./shared.js";
import { asCases, type SavedReport, type ExecutionReport } from "./forms.js";

function download(data: unknown) {
  const file = new Blob([JSON.stringify(data, null, 2) + "\n"], {
    type: "application/json",
  });
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = "mcp-cases.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function Timeline({
  history = [],
  clear = undefined,
  load = undefined,
  events = false,
}: {
  history?: SavedReport[];
  clear?: () => void;
  load?: (row: SavedReport) => void;
  events?: boolean;
}) {
  const { t, data, act, locked } = useLab();
  const [expanded, setExpanded] = useState<number | string | null>(null);
  type Row = Partial<ExecutionReport> & {
    id: number | string;
    time: number;
    method?: string;
    params?: unknown;
  };
  const rows: Row[] = events ? (data.events ?? []) : history;
  const Icon = events ? Radio : History;
  function save() {
    if (
      window.confirm(
        t(
          "The file contains request arguments, which may include sensitive data. Export cases?",
          "文件会包含请求参数，其中可能有敏感数据。确认导出用例？",
        ),
      )
    )
      download(asCases(history));
  }
  return (
    <section className="card timeline">
      <div className="row between wrap section-head">
        <div>
          <h1>
            {events
              ? t("Server events", "服务事件")
              : t("Request history", "请求历史")}
          </h1>
          <p>
            {events
              ? t(
                  "Recent notifications, progress and server logs for this connection.",
                  "当前连接的通知、进度和服务日志。",
                )
              : t(
                  "This tab only. Loading a request will not run it.",
                  "仅在当前标签页保留。载入请求后需手动发送。",
                )}
          </p>
        </div>
        <div className="row wrap">
          {!events && (
            <button disabled={!rows.some((x) => x.request)} onClick={save}>
              <Download />
              {t("Export cases", "导出用例")}
            </button>
          )}
          <button
            disabled={!rows.length || locked}
            onClick={() => (events ? act("clearEvents") : clear?.())}
          >
            <Trash2 />
            {t("Clear", "清空")}
          </button>
        </div>
      </div>
      {!rows.length ? (
        <div className="empty">
          <Icon />
          <strong>
            {events
              ? t("No events yet", "暂无服务事件")
              : t("No requests yet", "暂无请求")}
          </strong>
        </div>
      ) : (
        rows.map((row) => (
          <div className="timeline-item" key={row.id}>
            <button
              className="timeline-row"
              aria-expanded={expanded === row.id}
              onClick={() => setExpanded(expanded === row.id ? null : row.id)}
            >
              <time>{time(row.time)}</time>
              <code>{events ? row.method : row.request?.method || "—"}</code>
              {!events && (
                <>
                  <span>
                    {[row.request?.params?.name, row.request?.params?.uri].find(
                      (v) => typeof v === "string",
                    )}
                  </span>
                  <Status kind={row.kind ?? "unknown"} />
                  <small>{row.duration} ms</small>
                </>
              )}
            </button>
            {expanded === row.id && (
              <div className="timeline-detail">
                {events ? (
                  <CodeBox value={row.params || {}} title="params" />
                ) : (
                  <>
                    {row.request && (
                      <>
                        <button
                          disabled={locked}
                          onClick={() =>
                            load?.(row as import("./forms.js").SavedReport)
                          }
                        >
                          <ArrowUpRight />
                          {t("Load in workspace", "载入工作台")}
                        </button>
                        <CodeBox
                          value={row.request}
                          title={t("Request", "请求")}
                        />
                      </>
                    )}
                    {(row.response || row.error) && (
                      <CodeBox
                        value={row.response || row.error}
                        title={t("Response", "响应")}
                      />
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        ))
      )}
    </section>
  );
}
