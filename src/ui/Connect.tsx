import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  FlaskConical,
  Globe,
  KeyRound,
  Radio,
  Server,
  Settings2,
  ShieldCheck,
  SquareTerminal,
  TriangleAlert,
} from "lucide-react";
import {
  Code,
  CopyButton,
  Notice,
  Segments,
  Select,
  Spinner,
  readObject,
  useLab,
} from "./shared.js";

function Demo() {
  const { act, t, locked, loading } = useLab();
  return (
    <aside className="try-demo">
      <div className="row demo-kicker">
        <FlaskConical />
        {t("LOCAL DEMO", "本地示例")}
      </div>
      <h2>{t("Try a test server", "先试试示例服务")}</h2>
      <p>
        {t(
          "Run real MCP requests against a built-in server with sample data. No account required.",
          "使用内置服务和示例数据实际收发 MCP 请求，无需账号。",
        )}
      </p>
      <div className="snippet">
        <div className="row between">
          <code>tools/call</code>
          <span className="dots" aria-hidden="true">
            ● ● ●
          </span>
        </div>
        <Code
          value={{
            name: "calculate",
            arguments: { a: 24, operation: "add", b: 18 },
          }}
        />
      </div>
      <button
        className="primary light wide"
        disabled={locked}
        onClick={() => act("connect", { demo: true })}
      >
        {loading === "connect" ? <Spinner /> : <FlaskConical />}
        {t("Open demo", "打开示例")}
      </button>
      <button
        className="link wide"
        disabled={locked}
        onClick={() => act("connect", { demo: true, auth: "oauth" })}
      >
        {t("Try the OAuth flow", "体验 OAuth 授权流程")} <ArrowUpRight />
      </button>
    </aside>
  );
}

export function Connect() {
  const { t, data, act, locked, loading } = useLab();
  const [transport, setType] = useState("http");
  const [auth, setAuth] = useState("none");
  const [resource, setUrl] = useState("");
  const [clientId, setClient] = useState("");
  const [issuer, setIssuer] = useState("");
  const [scope, setScope] = useState("");
  const [persist, setPersist] = useState(false);
  const [profile, setProfile] = useState("");
  const [bearer, setToken] = useState("");
  const [headers, setHeaders] = useState("");
  const [protocol, setProtocol] = useState("auto");
  const [error, setError] = useState("");
  const local = transport === "stdio";
  const oauth = transport === "http" && auth === "oauth";
  const first = data.profiles?.[0];
  function connect(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      act("connect", {
        transport,
        protocol: transport === "sse" ? "legacy" : protocol,
        ...(local
          ? { profile: profile || first }
          : {
              resource: resource.trim(),
              auth,
              ...(oauth
                ? {
                    scope,
                    issuer,
                    clientId,
                    persist: persist && resource.startsWith("https:"),
                  }
                : {
                    bearer: auth === "bearer" ? bearer : undefined,
                    headers: headers.trim() ? readObject(headers, t) : {},
                  }),
            }),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  if (data.pending)
    return (
      <section className="card pending">
        <KeyRound />
        <h1>{t("Waiting for authorization", "等待授权")}</h1>
        <p>
          {t(
            "Finish signing in or cancel to start again.",
            "请在授权页完成登录，或取消后重新开始。",
          )}
        </p>
        <button onClick={() => act("cancel")} disabled={locked}>
          {t("Cancel authorization", "取消授权")}
        </button>
      </section>
    );
  return (
    <div className="landing">
      <div className="welcome">
        <form className="setup" onSubmit={connect}>
          <div className="setup-title">
            <h1>{t("Connect to an MCP server", "连接 MCP 服务")}</h1>
            <p>
              {t(
                "Explore tools, send requests and inspect responses.",
                "浏览工具、发送请求，检查每一次调用的结果。",
              )}
            </p>
          </div>
          <div className="field">
            <span>{t("Transport", "传输方式")}</span>
            <Segments
              label={t("Transport", "传输方式")}
              value={transport}
              onChange={(id) => {
                setType(id);
                setAuth("none");
                setError("");
                setToken("");
                setHeaders("");
              }}
              options={[
                ["http", "Streamable HTTP", Globe],
                ["sse", "SSE", Radio],
                ["stdio", "stdio", SquareTerminal],
              ]}
              disabled={locked}
            />
          </div>
          {local ? (
            <>
              {first ? (
                <label>
                  {t("Local server", "本地服务")}
                  <Select
                    value={profile || first}
                    onChange={(e) => setProfile(e.target.value)}
                  >
                    {data.profiles?.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </Select>
                </label>
              ) : (
                <Notice info>
                  {t(
                    "Review examples/servers.example.json, copy it to servers.local.json and restart the lab to choose a local command.",
                    "检查 examples/servers.example.json 后将它复制为 servers.local.json，重启调试台即可选择本地命令。",
                  )}
                </Notice>
              )}
              <p className="hint">
                <TriangleAlert />
                {t(
                  "Only run trusted profiles. The process runs with your system permissions.",
                  "只运行可信的配置，进程会使用当前系统账号的权限。",
                )}
              </p>
            </>
          ) : (
            <>
              <label>
                {t("Server URL", "服务地址")}
                <input
                  type="url"
                  required
                  spellCheck="false"
                  autoComplete="off"
                  placeholder={
                    transport === "http"
                      ? "https://example.com/mcp"
                      : "http://localhost:3000/sse"
                  }
                  value={resource}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </label>
              <label>
                {t("Authentication", "认证方式")}
                <Select
                  value={auth}
                  onChange={(e) => {
                    setAuth(e.target.value);
                    setToken("");
                  }}
                >
                  <option value="none">{t("None", "无认证")}</option>
                  <option value="bearer">Bearer Token</option>
                  {transport === "http" && (
                    <option value="oauth">OAuth 2.1 · PKCE</option>
                  )}
                </Select>
              </label>
              {auth === "bearer" && (
                <label>
                  Bearer Token
                  <input
                    type="password"
                    required
                    value={bearer}
                    autoComplete="off"
                    placeholder={t(
                      "Token only, without the Bearer prefix",
                      "只填令牌，无需 Bearer 前缀",
                    )}
                    onChange={(e) => setToken(e.target.value)}
                  />
                </label>
              )}
              {oauth && (
                <>
                  <label>
                    {t("Public client ID", "公共 Client ID")}
                    <input
                      value={clientId}
                      placeholder={t(
                        "Leave blank for dynamic registration",
                        "留空以动态注册",
                      )}
                      onChange={(e) => setClient(e.target.value)}
                    />
                  </label>
                  <label>
                    {t("Scopes", "授权范围")}
                    <input
                      value={scope}
                      placeholder={t(
                        "Optional, separated by spaces",
                        "选填，多个范围用空格分隔",
                      )}
                      onChange={(e) => setScope(e.target.value)}
                    />
                  </label>
                  <label>
                    {t("Trusted issuer URL", "可信签发方地址")}
                    <input
                      type="url"
                      value={issuer}
                      placeholder={t(
                        "Optional for same-origin providers",
                        "同源授权可留空",
                      )}
                      onChange={(e) => setIssuer(e.target.value)}
                    />
                  </label>
                  <div className="field">
                    <span>{t("Callback URL", "回调地址")}</span>
                    <div className="row between code-field">
                      <code>{data.callback}</code>
                      <CopyButton value={data.callback} />
                    </div>
                  </div>
                  {resource.startsWith("https:") && (
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={persist}
                        onChange={(e) => setPersist(e.target.checked)}
                      />
                      {t(
                        "Replace the saved grant for this port in the system keychain.",
                        "保存至系统钥匙串，替换当前端口原有授权。",
                      )}
                    </label>
                  )}
                </>
              )}
            </>
          )}
          <details className="advanced">
            <summary>
              <Settings2 />
              {t("Advanced settings", "高级设置")}
              <ChevronDown />
            </summary>
            {transport !== "sse" && (
              <label>
                {t("Protocol negotiation", "协议协商")}
                <Select
                  value={protocol}
                  onChange={(e) => setProtocol(e.target.value)}
                >
                  <option value="auto">
                    {t(
                      "Auto · discover, then initialize",
                      "自动 · 先发现，再尝试初始化",
                    )}
                  </option>
                  <option value="legacy">
                    {t("Legacy · initialize only", "旧版 · 仅初始化")}
                  </option>
                  <option value="modern">2026-07-28 · server/discover</option>
                </Select>
              </label>
            )}
            {!local && !oauth && (
              <label>
                {t("Custom headers (JSON)", "自定义请求头（JSON）")}
                <textarea
                  spellCheck="false"
                  autoComplete="off"
                  rows={3}
                  value={headers}
                  placeholder={'{"X-API-Key": "…"}'}
                  onChange={(e) => setHeaders(e.target.value)}
                />
              </label>
            )}
          </details>
          {error && <Notice onClose={() => setError("")}>{error}</Notice>}
          <button
            className="primary wide"
            disabled={locked || (local && !first)}
          >
            {loading === "connect" ? <Spinner /> : <Server />}
            {oauth ? t("Authorize", "前往授权") : t("Connect", "连接服务")}
            <ArrowRight />
          </button>
          <button
            type="button"
            disabled={locked}
            className="link wide restore"
            onClick={() => act("restore")}
          >
            <KeyRound />
            {t("Restore from keychain", "从系统钥匙串恢复")}
          </button>
        </form>
        <Demo />
      </div>
      <div className="privacy">
        <ShieldCheck />
        {t(
          "Runs on this device. Credentials stay in memory unless you save an OAuth grant.",
          "仅在本机运行。凭证默认只保存在内存中，OAuth 授权可选择保存。",
        )}
      </div>
    </div>
  );
}
