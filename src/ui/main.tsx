import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  History,
  Info,
  KeyRound,
  Languages,
  LayoutGrid,
  Moon,
  Radio,
  RefreshCcw,
  Sun,
  Unplug,
} from "lucide-react";
import {
  Context,
  CodeBox,
  IconButton,
  Modal,
  Notice,
  Spinner,
  repo,
  useLab,
} from "./shared.js";
import { localize } from "./messages.js";
import { Connect } from "./Connect.js";
import { Workspace } from "./Workspace.js";
import { Timeline } from "./Timeline.js";
import { OAuth } from "./OAuth.js";
import {
  forReplay,
  type SavedReport,
  type ExecutionReport,
  type Replay,
} from "./forms.js";
import type { Lab } from "../lab.js";
import type { McpSession, Catalog } from "../mcp.js";
import "./style.css";

type DashboardResponse = DashboardState & {
  report?: ExecutionReport;
  catalog?: Catalog;
  handshake?: McpSession["handshake"];
  url?: string;
};
async function api(
  payload?: Record<string, unknown>,
): Promise<DashboardResponse> {
  const response = await fetch(payload ? "/api/action" : "/api/state", {
    headers: { "X-MCP-Lab": "1", "Content-Type": "application/json" },
    ...(payload ? { method: "POST", body: JSON.stringify(payload) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Request failed.");
  return result;
}

type LabView = ReturnType<Lab["view"]>;
type DashboardState = Partial<Omit<LabView, "session">> & {
  callback?: string;
  profiles?: string[];
  pending?: boolean;
  connectionId?: string;
  online?: boolean;
  info?: McpSession["info"];
  connectionError?: string;
  cancellable?: boolean;
  progress?: NonNullable<McpSession["active"]>["progress"];
  events?: McpSession["events"];
  session?: Partial<LabView["session"]> &
    Pick<McpSession["config"], "resource" | "transport" | "auth" | "demo">;
};
export function useBackend() {
  const [data, setData] = useState<DashboardState>({});
  const [loading, setLoading] = useState("");
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const action = useRef("");
  const revision = useRef(0);

  function sync(result: DashboardResponse) {
    const { report, catalog, handshake, url, ...state } = result;

    setData(state);
    setOffline(false);
  }
  useEffect(() => {
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    async function update() {
      const when = revision.current;
      try {
        const result = await api();
        if (
          !stopped &&
          when === revision.current &&
          (!action.current ||
            action.current === "request" ||
            action.current === "catalog")
        )
          sync(result);
      } catch {
        if (!stopped && when === revision.current) setOffline(true);
      }
      if (!stopped) timer = setTimeout(update, action.current ? 500 : 1800);
    }
    update();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);
  async function act(name: string, options: Record<string, unknown> = {}) {
    const cancel = name === "cancelRequest";
    if (action.current && !cancel) return;
    if (!cancel) {
      action.current = name;
      setError("");
      setLoading(name);
    }
    revision.current++;
    try {
      const result = await api({
        ...options,
        action: name,
        connectionId: data.connectionId,
      });
      if (!cancel) sync(result);
      if (result.url) location.assign(result.url);
      return result;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      revision.current++;
      if (!cancel) {
        action.current = "";
        setLoading("");
      }
    }
  }
  return {
    data,
    error,
    setError,
    loading,
    offline,
    act,
    locked: !!loading || !!data.busy || offline || !data.callback,
  };
}

function Controls({
  zh,
  dark,
  toggleTheme,
  toggleLanguage,
}: {
  zh: boolean;
  dark: boolean;
  toggleTheme: () => void;
  toggleLanguage: () => void;
}) {
  const { t } = useLab();
  return (
    <div className="row controls">
      <a
        className="icon docs"
        href={repo + (zh ? "/blob/main/README.zh-CN.md" : "#readme")}
        target="_blank"
        rel="noreferrer"
        aria-label={t("Documentation", "文档")}
        title={t("Documentation", "文档")}
      >
        <BookOpen />
      </a>
      <IconButton
        label={
          dark ? t("Light theme", "浅色模式") : t("Dark theme", "深色模式")
        }
        onClick={toggleTheme}
      >
        {dark ? <Sun /> : <Moon />}
      </IconButton>
      <button className="lang link" onClick={toggleLanguage}>
        <Languages />
        {zh ? "EN" : "中文"}
      </button>
    </div>
  );
}
function Logo() {
  return (
    <div className="row brand">
      <img alt="" width="33" height="33" src="/lab.svg" />
      MCP Test Lab
    </div>
  );
}
function Alerts() {
  const { offline, error, setError, data, t, msg } = useLab();
  const oauthError =
    !data.session && data.logs?.[0]?.kind === "err"
      ? data.logs[0].message
      : null;
  const [ignored, ignore] = useState<string | null>(null);
  if (offline)
    return (
      <Notice>
        {t(
          "Local server offline. Restart it to reconnect.",
          "本地服务离线，请重新启动。",
        )}
      </Notice>
    );
  if (error)
    return (
      <Notice
        onClose={() => {
          setError("");
          ignore(oauthError);
        }}
      >
        {msg(error)}
      </Notice>
    );
  if (oauthError && ignored !== oauthError)
    return (
      <Notice onClose={() => ignore(oauthError)}>{msg(oauthError)}</Notice>
    );
}
function ServerBar() {
  const { data, act, locked, t } = useLab();
  const [dialog, setDialog] = useState("");
  const [forget, setForget] = useState(false);
  const [handshake, setHandshake] = useState<McpSession["handshake"]>([]);
  const s = data.session!;
  async function info() {
    const result = await act("handshake");
    if (!result) return;
    setHandshake(result.handshake ?? []);
    setDialog("info");
  }
  return (
    <>
      <div className="serverbar">
        <div className="container row between">
          <div className="row server-info">
            <span
              className={"dot" + (data.online ? "" : " off")}
              role="img"
              aria-label={
                data.online ? t("Connected", "已连接") : t("Offline", "离线")
              }
            />
            <strong>
              {data.info?.server?.name || t("MCP server", "MCP 服务")}
            </strong>
            {s.demo && (
              <span className="tag demo">{t("Local demo", "本地示例")}</span>
            )}
            <span className="origin">
              {s.transport === "http"
                ? "Streamable HTTP"
                : s.transport === "sse"
                  ? "SSE"
                  : "stdio"}
            </span>
            <span className="endpoint">
              {s.demo ? data.info?.protocol || "" : s.resource}
            </span>
            <IconButton
              label={t("Server details", "服务详情")}
              onClick={info}
              disabled={locked}
            >
              <Info />
            </IconButton>
          </div>
          <div className="row tight">
            <IconButton
              label={t("Reconnect", "重新连接")}
              onClick={() => act("reconnect")}
              disabled={locked}
            >
              <RefreshCcw />
            </IconButton>
            <button
              disabled={locked}
              className="link disconnect"
              onClick={() => {
                setForget(false);
                setDialog("disconnect");
              }}
              aria-label={t("Disconnect", "断开连接")}
            >
              <Unplug />
              <span>{t("Disconnect", "断开连接")}</span>
            </button>
          </div>
        </div>
      </div>
      {dialog === "info" && (
        <Modal
          title={t("Server details", "服务详情")}
          close={() => setDialog("")}
        >
          <p>{s.resource}</p>
          <CodeBox
            title={t("Negotiated capabilities", "协商结果")}
            value={data.info || {}}
          />
          <CodeBox
            title={t(
              "Handshake messages captured on this transport",
              "此连接捕获的握手消息",
            )}
            value={handshake}
          />
        </Modal>
      )}
      {dialog === "disconnect" && (
        <Modal
          title={t("Disconnect from server?", "断开服务连接？")}
          close={() => setDialog("")}
        >
          <p>
            {t(
              "Request history and events will be cleared. Scheduled checks will stop.",
              "请求历史和事件将被清空，自动巡检也会停止。",
            )}
          </p>
          {data.persist && (
            <label className="check">
              <input
                type="checkbox"
                checked={forget}
                onChange={(e) => setForget(e.target.checked)}
              />
              {t(
                "Also delete the saved grant for this port.",
                "同时删除当前端口保存的授权。",
              )}
            </label>
          )}
          <div className="row end">
            <button onClick={() => setDialog("")}>{t("Cancel", "取消")}</button>
            <button
              disabled={locked}
              className="danger"
              onClick={() => {
                setDialog("");
                act("disconnect", { forget });
              }}
            >
              {t("Disconnect", "断开连接")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function Connected({ controls }: { controls: React.ReactNode }) {
  const { t, data } = useLab();
  const [page, setPage] = useState("workspace");
  const [history, setHistory] = useState<SavedReport[]>([]);
  const [replay, setReplay] = useState<Replay | null>(null);
  const tabs: [string, string, typeof LayoutGrid, number?][] = [
    ["workspace", t("Workspace", "工作台"), LayoutGrid],
    ["history", t("History", "历史"), History, history.length],
    ["events", t("Events", "事件"), Radio, data.events?.length ?? 0],
  ];
  if (data.session?.auth === "oauth") tabs.push(["oauth", "OAuth", KeyRound]);
  function save(report: ExecutionReport) {
    const row = { ...report, id: crypto.randomUUID() };
    const size = JSON.stringify(row).length;
    setHistory((list) => {
      let total = size;
      return [
        { ...row, size },
        ...list.filter((x) => (total += x.size) < 8000000),
      ].slice(0, 50);
    });
  }
  function load(row: SavedReport) {
    setReplay({ id: crypto.randomUUID(), input: forReplay(row), report: row });
    setPage("workspace");
  }
  return (
    <>
      <header>
        <div className="container row mast">
          <Logo />
          <nav>
            {tabs.map(([key, label, Icon, count]) => (
              <button
                key={key}
                aria-current={page === key ? "page" : undefined}
                onClick={() => setPage(key)}
              >
                <Icon />
                {label}
                {!!count && <span className="count">{count}</span>}
              </button>
            ))}
          </nav>
          {controls}
        </div>
      </header>
      <ServerBar />
      <main className="container">
        <Alerts />
        <div hidden={page !== "workspace"}>
          <Workspace save={save} replay={replay} />
        </div>
        {page === "history" && (
          <Timeline
            history={history}
            load={load}
            clear={() => setHistory([])}
          />
        )}
        {page === "events" && <Timeline events />}
        {page === "oauth" && <OAuth />}
      </main>
    </>
  );
}

function App() {
  const [zh, setZh] = useState(() =>
    (localStorage.getItem("lang") || navigator.language).startsWith("zh"),
  );
  const [dark, setDark] = useState(
    () =>
      (localStorage.getItem("theme") ||
        (matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light")) === "dark",
  );
  const backend = useBackend();
  const { data } = backend;
  const t = (en: string, cn: string) => (zh ? cn : en);
  useEffect(() => {
    document.documentElement.lang = zh ? "zh-CN" : "en";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [zh, dark]);
  const controls = (
    <Controls
      zh={zh}
      dark={dark}
      toggleLanguage={() => {
        localStorage.setItem("lang", zh ? "en" : "zh");
        setZh(!zh);
      }}
      toggleTheme={() => {
        localStorage.setItem("theme", dark ? "light" : "dark");
        setDark(!dark);
      }}
    />
  );

  return (
    <Context.Provider
      value={{ ...backend, t, zh, msg: (value) => localize(value, zh) }}
    >
      {data.session ? (
        <Connected key={data.connectionId} controls={controls} />
      ) : (
        <>
          <header>
            <div className="row container mast">
              <Logo />
              {controls}
            </div>
          </header>
          <main className="container">
            <Alerts />
            {data.callback ? (
              <Connect />
            ) : (
              <div className="empty">
                <Spinner />
                {t("Connecting to the local lab…", "正在连接本地调试台…")}
              </div>
            )}
          </main>
        </>
      )}
    </Context.Provider>
  );
}
const root = document.getElementById("root");
if (!root) throw new Error("Missing app root.");
createRoot(root).render(<App />);
