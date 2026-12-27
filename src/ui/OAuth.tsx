import { useState } from "react";
import {
  Activity,
  ChevronRight,
  Clock3,
  KeyRound,
  RefreshCcw,
  ShieldCheck,
} from "lucide-react";
import { Modal, Notice, Select, time, useLab } from "./shared.js";

export function OAuth() {
  const { data, t, locked, act, msg } = useLab();
  const s = data.session!;
  const [mode, setMode] = useState(data.mode);
  const [lead, setLead] = useState(data.lead);
  const [interval, setInterval] = useState(data.interval);
  const [dailyTime, setDailyTime] = useState(data.dailyTime);
  const [confirm, set] = useState<string | null>(null);
  const [count, rounds] = useState(3);
  function ttl(end?: number | null) {
    if (!end) return t("Unknown", "未知");
    return end < Date.now()
      ? t("Expired", "已过期")
      : Math.ceil((end - Date.now()) / 1000) + " s";
  }
  const tests: Record<string, string> = {
    chain: t("Rotation chain", "连续轮换"),
    race: t("Concurrent refresh", "并发刷新"),
    replay: t("Old token reuse", "旧令牌重用"),
  };
  const modes: Record<string, string> = {
    manual: t("Manual", "手动"),
    early: t("Before expiry", "到期前刷新"),
    reactive: t("On probe 401", "探测遇 401 刷新"),
    daily: t("Daily check", "每日巡检"),
  };
  return (
    <div className="oauth">
      <section className="card span">
        <div className="section-head row between wrap">
          <h1>{t("OAuth diagnostics", "OAuth 调试")}</h1>
          <span className="tag">
            {data.persist
              ? t("System keychain", "系统钥匙串")
              : t("In memory", "仅内存")}
          </span>
        </div>
        <div className="stats">
          <div>
            <small>Access Token</small>
            <strong>{ttl(s.expires)}</strong>
            <code>{s.access}</code>
          </div>
          <div>
            <small>Refresh Token</small>
            <strong>
              {s.refresh ? ttl(s.rtExpires) : t("Not issued", "未签发")}
            </strong>
            <code>{s.refresh}</code>
          </div>
          <div>
            <small>{t("Refreshes", "刷新次数")}</small>
            <strong>{s.generation}</strong>
            <small>Scope · {s.scope || "—"}</small>
          </div>
        </div>
        <p>
          {t(
            "Only short SHA-256 fingerprints are shown. Probes read metadata and never run tools.",
            "仅展示 SHA-256 短指纹。探测只读服务元数据，不会调用工具。",
          )}
        </p>
        <div className="row wrap">
          <button
            className="primary"
            disabled={locked}
            onClick={() => act("probe")}
          >
            <Activity />
            {t("Verify access", "验证访问")}
          </button>
          <button
            disabled={!s.refresh || locked}
            onClick={() => act("refresh")}
          >
            <RefreshCcw />
            {t("Refresh now", "立即刷新")}
          </button>
          {s.refresh && (
            <button disabled={locked} onClick={() => act("dailyCheck")}>
              {t("Check now", "立即巡检")}
            </button>
          )}
          {!s.demo && !data.persist && s.resource.startsWith("https:") && (
            <button disabled={locked} onClick={() => set("saveSession")}>
              <KeyRound />
              {t("Save grant", "保存授权")}
            </button>
          )}
        </div>
      </section>
      <div className="column">
        <section className="card">
          <h2>
            <Clock3 />
            {t("Refresh policy", "刷新策略")}
          </h2>
          <label>
            {t("Mode", "模式")}
            <Select value={mode} onChange={(e) => setMode(e.target.value)}>
              {Object.entries(modes).map(([k, label]) => (
                <option
                  value={k}
                  key={k}
                  disabled={
                    k !== "manual" &&
                    (!s.refresh || (k === "early" && !s.expires))
                  }
                >
                  {label}
                </option>
              ))}
            </Select>
          </label>
          {mode === "daily" && (
            <label>
              {t("Local time", "本地时间")}
              <input
                type="time"
                value={dailyTime}
                onChange={(e) => setDailyTime(e.target.value)}
              />
            </label>
          )}
          {mode === "early" && (
            <label>
              {t("Seconds before expiry", "到期前秒数")}
              <input
                type="number"
                value={lead}
                min="1"
                max="3600"
                onChange={(e) => setLead(+e.target.value)}
              />
            </label>
          )}
          {mode === "reactive" && (
            <label>
              {t("Probe interval (s)", "探测间隔（秒）")}
              <input
                type="number"
                min="5"
                max="3600"
                value={interval}
                onChange={(e) => setInterval(+e.target.value)}
              />
            </label>
          )}
          <p>
            {t("Active", "当前")} · {modes[data.mode ?? "manual"]}{" "}
            {data.next ? new Date(data.next).toLocaleString() : ""}
          </p>
          {mode !== "manual" && (
            <p>
              {t(
                "Runs while Node is running, even after this tab closes.",
                "Node 运行期间会持续执行，关闭网页不会停止任务。",
              )}
            </p>
          )}
          <button
            onClick={() => act("policy", { mode, lead, interval, dailyTime })}
            disabled={locked || !s.refresh}
          >
            {t("Apply policy", "应用策略")}
          </button>
        </section>
        {s.refresh && (
          <section className="card">
            <h2>
              <ShieldCheck />
              {t("Strict rotation tests", "严格轮换测试")}
            </h2>
            <p>
              {t(
                "Use an isolated test grant. Reuse can revoke the whole grant.",
                "仅使用独立测试授权，重用令牌可能导致授权整体失效。",
              )}
            </p>
            {Object.entries(tests).map(([key, label]) => (
              <button
                key={key}
                className="wide between"
                disabled={locked}
                onClick={() => set(key)}
              >
                {label}
                <ChevronRight />
              </button>
            ))}
          </section>
        )}
      </div>
      <div className="column">
        <section className="card">
          <h2>{t("OAuth activity", "授权日志")}</h2>
          <div className="entries">
            {data.logs?.map((x) => (
              <div key={x.id} className={x.kind}>
                <div>
                  <strong>{msg(x.action)}</strong>
                  <p>{msg(x.message)}</p>
                </div>
                <time>{time(x.time)}</time>
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <h2>{t("Daily checks", "巡检记录")}</h2>
          {!data.history?.length ? (
            <p>{t("No checks yet.", "暂无巡检记录。")}</p>
          ) : (
            data.history?.map((x, i) => (
              <div key={i}>
                <strong>{new Date(x.time).toLocaleString()}</strong>
                <p>
                  Refresh · {msg(x.refresh)} / MCP · {msg(x.list)}
                </p>
                <p>{msg(x.detail)}</p>
              </div>
            ))
          )}
        </section>
      </div>
      {confirm && (
        <Modal
          title={tests[confirm] || t("Save grant", "保存授权")}
          close={() => set(null)}
        >
          <Notice info={confirm === "saveSession"}>
            {confirm === "saveSession"
              ? t(
                  "This replaces the saved grant for this port.",
                  "将替换此端口上一次保存的授权。",
                )
              : t(
                  "This can invalidate your grant. Proceed only with a dedicated test account.",
                  "操作可能使授权失效，请仅使用独立测试账号。",
                )}
          </Notice>
          {confirm === "chain" && (
            <label>
              {t("Rounds", "轮换次数")}
              <Select value={count} onChange={(e) => rounds(+e.target.value)}>
                <option>3</option>
                <option>10</option>
              </Select>
            </label>
          )}
          <div className="row end">
            <button onClick={() => set(null)}>{t("Cancel", "取消")}</button>
            <button
              className="primary"
              onClick={() => {
                act(confirm, { confirm: true, count });
                set(null);
              }}
            >
              {t("Confirm", "确认")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
