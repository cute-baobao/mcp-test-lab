import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Copy,
  Fingerprint,
  FlaskConical,
  KeyRound,
  KeySquare,
  Link2,
  LoaderCircle,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Waypoints,
  Workflow,
  X,
} from "lucide-react";
import "./style.css";

const time = (n) => new Date(n).toLocaleTimeString("zh-CN", { hour12: false });
const left = (n) => (n <= 0 ? "已到期" : Math.ceil(n / 1000) + " 秒");
const modes = {
  manual: "手动刷新",
  daily: "每日巡检",
  early: "到期前刷新",
  reactive: "401 后刷新",
};
const tests = [
  ["replay", "旧令牌重用", "刷新后重用旧令牌，预期被拒绝", RotateCcw],
  ["race", "并发刷新", "同时发起两次刷新，预期一次成功", Workflow],
  ["chain", "连续轮换", "每轮检查指纹、权限与只读调用", Waypoints],
];
async function api(action, opts = {}) {
  const r = await fetch(action ? "/api/action" : "/api/state", {
    headers: { "X-Token-Lab": "1", "Content-Type": "application/json" },
    ...(action
      ? { method: "POST", body: JSON.stringify({ action, ...opts }) }
      : {}),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "请求失败");
  return data;
}
function App() {
  const [data, set] = useState({ logs: [] }),
    [now, tick] = useState(Date.now()),
    [loading, busy] = useState(""),
    [err, error] = useState("");
  const [dialog, open] = useState(""),
    [resource, url] = useState(""),
    [clientId, client] = useState(""),
    [persist, save] = useState(false);
  const [forget, setForget] = useState(false);
  const [dailyTime, setDailyTime] = useState("09:00");
  useEffect(() => {
    setDailyTime(data.dailyTime || "09:00");
  }, [data.dailyTime]);
  const [lead, setLead] = useState(15),
    [interval, setIntervalSec] = useState(10),
    [count, rounds] = useState(3),
    [offline, setOffline] = useState(false);
  const s = data.session,
    locked = !!loading || data.busy || offline;
  useEffect(() => {
    let active = true;
    const update = async () => {
      tick(Date.now());
      try {
        const state = await api();
        if (active) {
          set(state);
          setOffline(false);
        }
      } catch {
        if (active) setOffline(true);
      }
    };
    update();
    const id = setInterval(update, 1000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);
  useEffect(() => {
    if (data.mode) {
      setLead(data.lead);
      setIntervalSec(data.interval);
    }
  }, [data.mode, data.lead, data.interval]);
  async function act(action, opts = {}) {
    error("");
    busy(action);
    try {
      const result = await api(action, opts);
      tick(Date.now());
      set(result);
      open("");
      if (result.url) location.assign(result.url);
    } catch (e) {
      error(e.message);
      open("");
    } finally {
      busy("");
    }
  }
  const connect = (demo) =>
    act("connect", { demo, resource, clientId, persist });
  const expired = s && now >= s.expires;
  const test = tests.find((t) => t[0] === dialog);
  const remaining = s ? Math.min(s.expires - now, s.expires - s.issued) : 0;
  const progress = s
    ? Math.max(0, (100 * remaining) / (s.expires - s.issued))
    : 0;
  return (
    <>
      <header>
        <nav>
          <b className="brand">
            <i>
              <Fingerprint size={24} />
            </i>
            HyNote <span>Token Lab</span>
          </b>
          <span className="local">
            <span className={"dot " + (offline ? "bad" : "")} />
            {offline ? "服务已离线" : "本地运行"}
            <em />
            OAuth 2.1 · PKCE
          </span>
        </nav>
      </header>
      <main>
        <div className="row intro">
          <div>
            <h1>令牌调试台</h1>
            <p>检查 MCP 授权、刷新策略与令牌轮换</p>
          </div>
          {s ? (
            <button
              disabled={locked}
              onClick={() => {
                setForget(false);
                open("disconnect");
              }}
            >
              <Power />
              断开连接
            </button>
          ) : (
            <button
              disabled={locked || data.pending}
              onClick={() => act("restore")}
            >
              <KeyRound />
              从钥匙串恢复
            </button>
          )}
        </div>
        {err && (
          <div role="alert">
            <CircleAlert />
            {err}
            <button className="plain" onClick={() => error("")}>
              <X />
            </button>
          </div>
        )}
        {!s ? (
          <section className="hero">
            <div>
              <div className="eyebrow">
                <Link2 size={16} /> OAuth 连接
              </div>
              <h2>{data.pending ? "等待授权完成" : "连接你的 MCP 服务"}</h2>
              <p>
                {data.pending
                  ? "返回授权页完成登录，或取消后重新开始。"
                  : "使用独立的测试授权，仅申请 list 权限。也可以在本机模拟完整流程。"}
              </p>
              <div className="actions">
                {data.pending ? (
                  <button onClick={() => act("cancel")}>取消授权</button>
                ) : (
                  <>
                    <button
                      className="primary"
                      disabled={locked}
                      onClick={() => open("live")}
                    >
                      连接 HyNote <ArrowUpRight />
                    </button>
                    <button disabled={locked} onClick={() => connect(true)}>
                      <FlaskConical />
                      启动模拟会话
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="art" aria-hidden="true">
              <div>
                <RefreshCw />
                <KeySquare />
              </div>
            </div>
          </section>
        ) : (
          <>
            <section className="session">
              <div className="row">
                <div className="identity">
                  <span className={"badge " + (s.demo ? "demo" : "")}>
                    {s.demo ? "本机模拟" : "独立授权"}
                  </span>
                  <b>{s.demo ? "模拟 MCP 服务" : s.resource}</b>
                </div>
                <span className="muted">
                  {data.persist ? "系统钥匙串" : "仅内存"} · scope {s.scope}
                </span>
              </div>
              <div className="stats">
                <div>
                  <label>Access Token</label>
                  <strong>{expired ? "已到期" : left(remaining)}</strong>
                  <div className="track">
                    <i style={{ width: progress + "%" }} />
                  </div>
                  <code>{s.access}</code>
                </div>
                <div>
                  <label>Refresh Token</label>
                  <strong>
                    {s.rtExpires ? left(s.rtExpires - now) : "已签发"}
                  </strong>
                  <small>
                    {s.rtExpires ? "剩余有效时间" : "服务端未提供到期时间"}
                  </small>
                  <code>{s.refresh}</code>
                </div>
                <div>
                  <label>刷新次数</label>
                  <strong>{String(s.generation).padStart(2, "0")}</strong>
                  <small>最近签发 {time(s.issued)}</small>
                  <small>
                    {data.next
                      ? "下次任务 " +
                        new Date(data.next).toLocaleString("zh-CN", {
                          month: "numeric",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        })
                      : "自动任务未开启"}
                  </small>
                </div>
              </div>
              <div className="actions">
                {!s.demo && !data.persist && (
                  <button disabled={locked} onClick={() => act("saveSession")}>
                    <KeyRound />
                    存入系统钥匙串
                  </button>
                )}
                <button
                  className="primary"
                  disabled={locked}
                  onClick={() => act("refresh")}
                >
                  <RefreshCw />
                  立即刷新
                </button>
                <button disabled={locked} onClick={() => act("probe")}>
                  <Activity />
                  验证访问令牌
                </button>
                <span className="muted">
                  只读调用 list-notes，不显示笔记内容
                </span>
              </div>
            </section>
          </>
        )}
        <div className="grid">
          <div className="col">
            <section>
              <h3>
                <Clock3 />
                刷新策略
              </h3>
              {!data.dailyTime && data.mode && (
                <p>服务仍是旧版本，请重启 Token Lab 启用每日巡检。</p>
              )}
              <div className="tabs">
                {Object.entries(modes)
                  .filter(([k]) => k !== "daily" || data.dailyTime)
                  .map(([key, name]) => (
                    <button
                      key={key}
                      disabled={!s || locked}
                      className={data.mode === key ? "active" : ""}
                      onClick={() =>
                        act("policy", { mode: key, lead, interval, dailyTime })
                      }
                    >
                      {name}
                    </button>
                  ))}
              </div>
              {data.mode === "daily" && (
                <>
                  <div className="setting">
                    每天
                    <input
                      aria-label="每日巡检时间"
                      type="time"
                      value={dailyTime}
                      onChange={(e) => setDailyTime(e.target.value)}
                    />{" "}
                    <button
                      disabled={locked || !dailyTime}
                      onClick={() =>
                        act("policy", {
                          mode: "daily",
                          lead,
                          interval,
                          dailyTime,
                        })
                      }
                    >
                      保存时间
                    </button>
                  </div>
                  <p>
                    按电脑本地时间运行。当天手动巡检后，下一次自动巡检在明天。
                  </p>
                  <p>
                    {data.persist
                      ? "已保存计划，重启客户端后自动恢复。"
                      : "当前仅本次进程有效。真实授权时勾选系统钥匙串可在重启后恢复。"}
                  </p>
                </>
              )}
              {data.mode === "early" || data.mode === "reactive" ? (
                <div className="setting">
                  {data.mode === "early" ? "提前" : "每隔"}
                  <input
                    aria-label="秒数"
                    type="number"
                    min="1"
                    value={data.mode === "early" ? lead : interval}
                    onChange={(e) =>
                      (data.mode === "early" ? setLead : setIntervalSec)(
                        Number(e.target.value),
                      )
                    }
                  />
                  秒{data.mode === "early" ? "刷新" : "探测"}
                  <button
                    disabled={locked}
                    onClick={() =>
                      act("policy", { mode: data.mode, lead, interval })
                    }
                  >
                    应用
                  </button>
                </div>
              ) : null}
              <p>
                {data.mode === "early"
                  ? "按有效期提前刷新。刷新失败时暂停，避免重复请求。"
                  : data.mode === "reactive"
                    ? "定时只读探测，收到 401 时刷新并重试一次。"
                    : data.mode === "daily"
                      ? null
                      : "仅点击刷新或运行测试时换取新令牌。"}
              </p>
            </section>
            {data.dailyTime && (
              <section className="daily">
                <div className="row">
                  <h3>
                    <Activity />
                    巡检记录
                  </h3>
                  <button
                    disabled={!s || locked}
                    onClick={() => act("dailyCheck")}
                  >
                    立即巡检
                  </button>
                </div>
                <p>先刷新并验证轮换，再用新令牌调用 list-notes。</p>
                {data.history?.length ? (
                  <div className="reports">
                    <div className="report">
                      <small>本地时间</small>
                      <small>Refresh</small>
                      <small>List</small>
                    </div>
                    {data.history.map((row) => (
                      <div key={row.time}>
                        <div className="report">
                          <span>
                            {new Date(row.time).toLocaleString("zh-CN", {
                              month: "2-digit",
                              day: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: false,
                            })}
                          </span>
                          {[row.refresh, row.list].map((status, i) => (
                            <b
                              key={i}
                              className={
                                status === "通过"
                                  ? "pass"
                                  : status === "失败"
                                    ? "fail"
                                    : ""
                              }
                            >
                              {status}
                            </b>
                          ))}
                        </div>
                        {row.detail && (
                          <small className="fail">{row.detail}</small>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <small>暂无记录 · 最多保留 30 次结果</small>
                )}
              </section>
            )}
            <section>
              <h3>
                <ShieldCheck />
                轮换测试
              </h3>
              {tests.map(([key, name, desc, Icon]) => (
                <button
                  className="test"
                  aria-label={name}
                  key={key}
                  disabled={!s || locked}
                  onClick={() => open(key)}
                >
                  <Icon />
                  <span>
                    {name}
                    <small>{desc}</small>
                  </span>
                  <ArrowRight />
                </button>
              ))}
            </section>
          </div>
          <section className="log">
            <div className="row">
              <h3>
                <Activity />
                事件记录
              </h3>
              {locked && !offline ? (
                <span className="loading">
                  <LoaderCircle />
                  处理中
                </span>
              ) : (
                <span className="muted">{data.logs.length} 条</span>
              )}
            </div>
            {!data.logs.length ? (
              <div className="empty">
                <Activity />
                <b>等待首个事件</b>
                <p>连接后将在这里显示授权与刷新结果</p>
              </div>
            ) : (
              <div className="entries">
                {data.logs.map((l) => (
                  <div className={"entry " + l.kind} key={l.id}>
                    {l.kind === "err" ? <CircleAlert /> : <CheckCircle2 />}
                    <div>
                      <b>{l.action}</b>
                      <small>{l.message}</small>
                    </div>
                    <time>{time(l.time)}</time>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
        <footer>
          仅显示 SHA-256 指纹前 12 位 · 关闭页面后，本地进程仍会执行自动任务
        </footer>
      </main>
      {dialog && (
        <div className="overlay" onClick={() => !locked && open("")}>
          <section
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row">
              <h3>
                {dialog === "live" ? "连接 HyNote" : test?.[1] || "断开连接"}
              </h3>
              <button
                aria-label="关闭"
                className="plain"
                disabled={locked}
                onClick={() => open("")}
              >
                <X />
              </button>
            </div>
            {dialog === "live" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  connect(false);
                }}
              >
                <label>
                  MCP 地址
                  <input
                    autoFocus
                    required
                    type="url"
                    value={resource}
                    placeholder="https://your-domain.example/mcp"
                    onChange={(e) => url(e.target.value)}
                  />
                </label>
                <label>
                  公共 Client ID（选填）
                  <input
                    value={clientId}
                    placeholder="留空则自动注册"
                    onChange={(e) => client(e.target.value)}
                  />
                </label>
                <p>注册回调地址</p>
                <div className="row">
                  <code>{data.callback}</code>
                  <button
                    type="button"
                    aria-label="复制回调地址"
                    className="plain"
                    onClick={() => navigator.clipboard.writeText(data.callback)}
                  >
                    <Copy />
                  </button>
                </div>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={persist}
                    onChange={(e) => save(e.target.checked)}
                  />
                  存入系统钥匙串，替换此端口上次保存的授权
                </label>
                <button disabled={locked} className="primary">
                  前往授权 <ArrowUpRight />
                </button>
              </form>
            ) : (
              <>
                <p>
                  {dialog === "disconnect"
                    ? "停止自动任务并断开本地连接。已保存的会话可以在同一端口恢复。"
                    : dialog === "chain"
                      ? "每轮都会签发新令牌并执行一次只读调用。失败时停止。"
                      : "此测试会重复使用同一个刷新令牌。部分服务会撤销整个授权，请仅用于独立测试账号。测试后还会验证下一次刷新。"}
                </p>
                {dialog === "disconnect" && data.persist && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={forget}
                      onChange={(e) => setForget(e.target.checked)}
                    />
                    同时删除当前端口保存的会话
                  </label>
                )}
                {dialog === "chain" && (
                  <select
                    aria-label="轮换次数"
                    value={count}
                    onChange={(e) => rounds(+e.target.value)}
                  >
                    <option value="3">3 轮</option>
                    <option value="10">10 轮</option>
                  </select>
                )}
                <div className="actions">
                  <button
                    disabled={locked}
                    className="primary"
                    onClick={() =>
                      act(dialog, { confirm: true, count, forget })
                    }
                  >
                    {locked
                      ? "处理中…"
                      : dialog === "disconnect"
                        ? "确认断开"
                        : "开始测试"}
                  </button>
                  <button disabled={locked} onClick={() => open("")}>
                    取消
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
