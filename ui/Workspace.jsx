import React, { useEffect, useState, useRef } from "react";
import {
  ArrowRight,
  Braces,
  ChevronDown,
  FileText,
  FolderOpen,
  Layers,
  MessageSquareText,
  PanelLeft,
  RefreshCcw,
  Search,
  Wrench,
  X,
} from "lucide-react";
import { IconButton, Notice, Spinner, useLab } from "./shared.jsx";
import { Request } from "./Request.jsx";

function groupsFor(catalog, t, era) {
  function group(key, title, Icon, method) {
    return {
      key,
      title,
      Icon,
      items: (catalog[key] || []).map((entry, i) => ({
        ...entry,
        group: key,
        method,
        id: JSON.stringify([
          key,
          entry.name,
          entry.uri || entry.uriTemplate,
          i,
        ]),
      })),
    };
  }
  const legacy = era !== "modern";
  const presets = [
    [legacy ? "ping" : "server/discover", {}],
    ["tools/list", {}],
    ["tools/call", { name: "", arguments: {} }],
    ["resources/list", {}],
    ["resources/templates/list", {}],
    ["resources/read", { uri: "" }],
    ["prompts/list", {}],
    ["prompts/get", { name: "", arguments: {} }],
    [
      "completion/complete",
      {
        ref: { type: "ref/prompt", name: "summarize" },
        argument: { name: "language", value: "" },
      },
    ],
    ...(legacy
      ? [
          ["logging/setLevel", { level: "info" }],
          ["resources/subscribe", { uri: "" }],
          ["resources/unsubscribe", { uri: "" }],
        ]
      : []),
  ];
  const description = t(
    "Edit method and params to test a protocol request. You can paste a JSON-RPC object.",
    "修改 method 和 params 测试协议请求，也可粘贴完整的 JSON-RPC 对象。",
  );
  return [
    group("tools", t("Tools", "工具"), Wrench, "tools/call"),
    group("resources", t("Resources", "资源"), FileText, "resources/read"),
    group(
      "resourceTemplates",
      t("Templates", "资源模板"),
      Layers,
      "resources/read",
    ),
    group("prompts", t("Prompts", "提示词"), MessageSquareText, "prompts/get"),
    {
      key: "protocol",
      title: "JSON-RPC",
      Icon: Braces,
      items: [
        {
          name: t("Custom request", "自定义请求"),
          description,
          group: "protocol",
          id: "custom",
          payload: { method: "tools/list", params: {} },
        },
        ...presets.map(([method, params]) => ({
          name: method,
          description,
          group: "protocol",
          id: method,
          preset: true,
          payload: { method, params },
        })),
      ],
    },
  ];
}
export function Workspace({ save, replay }) {
  const { data, t, msg, locked, act, loading } = useLab();
  const [catalog, setCatalog] = useState(null);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState(null);
  const [collapsed, setCollapsed] = useState({ protocol: true });
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(null);
  const groups = groupsFor(catalog || {}, t, data.info?.era);
  const items = groups.flatMap((g) => g.items);
  const current = loaded || items.find((x) => x.id === selected) || items[0];
  const busy = loading === "catalog";
  const search = filter.trim().toLowerCase();
  const shown = groups.map((g) => ({
    ...g,
    items: g.items.filter((item) =>
      [
        item.name,
        item.description,
        data.session.demo && msg(item.description),
        item.uri,
        item.uriTemplate,
      ].some((v) => typeof v === "string" && v.toLowerCase().includes(search)),
    ),
  }));
  const requestCatalog = async () => {
    const res = await act("catalog");
    if (res?.catalog) {
      setCatalog(res.catalog);
      if (
        !res.catalog.tools.length &&
        !res.catalog.resources.length &&
        !res.catalog.prompts.length &&
        !res.catalog.resourceTemplates.length
      )
        setCollapsed({});
    }
  };
  const started = useRef(false);
  useEffect(() => {
    if (data.online && !locked && !started.current) {
      started.current = true;
      requestCatalog();
    }
  }, [data.online, locked]);
  useEffect(() => {
    if (!replay) return;
    const { method, params, notification, timeout, progress } = replay.input;
    setLoaded({
      id: replay.id,
      name: method,
      group: "protocol",
      notification,
      timeout,
      progress,
      payload: { method, params },
    });
    setSelected(null);
    setOpen(false);
  }, [replay]);
  const sidebar = (
    <>
      <div className="row between explorer-title">
        <h2>{t("Explorer", "服务目录")}</h2>
        <div className="row tight">
          <IconButton
            label={
              busy
                ? t("Cancel discovery", "取消读取目录")
                : t("Refresh catalog", "刷新目录")
            }
            disabled={!busy && (locked || !data.online)}
            onClick={busy ? () => act("cancelRequest") : requestCatalog}
          >
            {busy ? <X /> : <RefreshCcw />}
          </IconButton>
          <IconButton
            className="mobile"
            label={t("Close explorer", "关闭目录")}
            onClick={() => setOpen(false)}
          >
            <X />
          </IconButton>
        </div>
      </div>
      <div className="search">
        <Search />
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t("Search catalog", "搜索目录")}
          aria-label={t("Search catalog", "搜索目录")}
        />
      </div>
      <div className="tree">
        {shown.map(({ key, title, items, Icon }) =>
          !items.length && search ? null : (
            <div key={key} className={"group " + key}>
              <button
                className="branch"
                aria-expanded={!!search || !collapsed[key]}
                onClick={() =>
                  setCollapsed({ ...collapsed, [key]: !collapsed[key] })
                }
              >
                <Icon />
                {title}
                <span className="count">{items.length}</span>
                <ChevronDown
                  className={!search && collapsed[key] ? "folded" : ""}
                />
              </button>
              {(search || !collapsed[key]) &&
                items.map((item) => (
                  <button
                    className="leaf"
                    key={item.id}
                    disabled={loading === "request"}
                    title={item.name}
                    aria-pressed={current?.id === item.id}
                    onClick={() => {
                      setLoaded(null);
                      setSelected(item.id);
                      setOpen(false);
                    }}
                  >
                    <span>{item.name}</span>
                    {current?.id === item.id && <ArrowRight />}
                  </button>
                ))}
            </div>
          ),
        )}
        {!shown.some((g) => g.items.length > 0) && (
          <div className="empty small">
            <FolderOpen />
            {t("No matches", "无匹配结果")}
          </div>
        )}
      </div>
    </>
  );
  return (
    <div className="workarea">
      {open && (
        <button
          className="scrim mobile"
          aria-label={t("Close explorer", "关闭目录")}
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={"explorer card" + (open ? " reveal" : "")}
        aria-label={t("Explorer", "服务目录")}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      >
        {sidebar}
      </aside>
      <div className="inspect">
        <button className="mobile browse" onClick={() => setOpen(true)}>
          <PanelLeft />
          {t("Browse catalog", "浏览目录")}
        </button>
        {catalog?.warnings?.map((warning, i) => (
          <Notice key={i}>
            {warning.method} · {msg(warning.message)}
          </Notice>
        ))}
        {!data.online ? (
          <Notice>
            {msg(data.connectionError) ||
              t(
                "The transport closed. Reconnect to continue.",
                "传输连接已断开，请重新连接。",
              )}
          </Notice>
        ) : !catalog && busy ? (
          <div className="empty">
            <Spinner />
            {t("Discovering capabilities…", "正在读取服务目录…")}
            <button onClick={() => act("cancelRequest")}>
              {t("Cancel request", "取消请求")}
            </button>
          </div>
        ) : (
          <Request
            key={current.id}
            item={current}
            save={save}
            previous={loaded ? replay.report : undefined}
          />
        )}
      </div>
    </div>
  );
}
