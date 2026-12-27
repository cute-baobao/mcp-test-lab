import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Check,
  Copy,
  LoaderCircle,
  X,
  CircleAlert,
  Info,
  ChevronDown,
} from "lucide-react";

type LabContext = ReturnType<typeof import("./main.js").useBackend> & {
  zh: boolean;
  t: (en: string, zh: string) => string;
  msg: (text?: string | null) => string;
};
export const Context = createContext<LabContext | null>(null);
export const useLab = () => {
  const lab = useContext(Context);
  if (!lab) throw new Error("Missing dashboard context.");
  return lab;
};
export const pretty = (v: unknown) => JSON.stringify(v, null, 2);
export const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
export const repo = "https://github.com/cute-baobao/mcp-test-lab";
export function readObject(text: string, t: LabContext["t"]) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw Error(
      t("Invalid JSON", "JSON 格式错误") +
        " · " +
        (e instanceof Error ? e.message : String(e)),
    );
  }
  if (!isObject(parsed))
    throw Error(t("Enter a JSON object.", "请输入 JSON 对象。"));
  return parsed;
}
export const time = (v: number) =>
  new Date(v).toLocaleTimeString([], { hour12: false });
export function Spinner() {
  return <LoaderCircle className="spin" aria-hidden="true" />;
}
export function IconButton({
  label,
  children,
  className = "",
  ...props
}: React.ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      className={"icon " + className}
      title={label}
      aria-label={label}
      {...props}
    >
      {children}
    </button>
  );
}

export function CopyButton({
  value,
  label,
}: {
  value: unknown;
  label?: string;
}) {
  const { t } = useLab();
  const [done, set] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        typeof value === "string" ? value : pretty(value),
      );
      set("ok");
    } catch {
      set("error");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => set(""), 1800);
  }
  return (
    <span className="copy-wrap">
      <IconButton label={label || t("Copy", "复制")} onClick={copy}>
        {done === "ok" ? <Check /> : <Copy />}
      </IconButton>
      {done && (
        <small className="tooltip" role="status">
          {done === "ok" ? t("Copied", "已复制") : t("Copy failed", "复制失败")}
        </small>
      )}
    </span>
  );
}

export function Notice({
  children,
  onClose,
  info = false,
}: React.PropsWithChildren<{ onClose?: () => void; info?: boolean }>) {
  const { t } = useLab();
  return (
    <div
      className={"notice" + (info ? " info" : "")}
      role={info ? "status" : "alert"}
    >
      {info ? <Info /> : <CircleAlert />}
      <div>{children}</div>
      {onClose && (
        <IconButton label={t("Dismiss", "关闭提示")} onClick={onClose}>
          <X />
        </IconButton>
      )}
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
}: React.PropsWithChildren<{ title: string; close: () => void }>) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useLab();
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal-body">
        <div className="row between">
          <h2>{title}</h2>
          <IconButton label={t("Close", "关闭")} onClick={close}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Segments<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled = false,
  style = "",
}: {
  options: [T, string, React.ElementType?][];
  value: T;
  onChange: (id: T) => void;
  label: string;
  disabled?: boolean;
  style?: string;
}) {
  return (
    <div className={"segments " + style} role="group" aria-label={label}>
      {options.map(([id, name, Icon]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          disabled={disabled}
        >
          {Icon && <Icon />}
          {name}
        </button>
      ))}
    </div>
  );
}
export function Select({ children, ...props }: React.ComponentProps<"select">) {
  return (
    <span className="select">
      <select {...props}>{children}</select>
      <ChevronDown />
    </span>
  );
}

const tokens =
  /("(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|-?\b\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?\b|\btrue\b|\bfalse\b|\bnull\b)/g;
export function Code({
  value,
  lines = false,
}: {
  value: unknown;
  lines?: boolean;
}) {
  const raw = pretty(value) ?? "";
  if (raw.length > 50000) return <pre>{raw}</pre>;
  return (
    <pre className="syntax">
      {raw.split("\n").map((line, index) => (
        <span className="line" key={index}>
          {lines && (
            <span aria-hidden="true" className="ln">
              {index + 1}
            </span>
          )}
          <span>
            {line.split(tokens).map((part, i) => {
              if (i % 2 === 0) return part;
              const key = i === 1 && line.trimStart().startsWith(part + ":");
              return (
                <span
                  key={i}
                  className={
                    key ? "key" : part.startsWith('"') ? "string" : "num"
                  }
                >
                  {part}
                </span>
              );
            })}
          </span>
        </span>
      ))}
    </pre>
  );
}

export function CodeBox({ value, title }: { value: unknown; title: string }) {
  return (
    <div className="codebox">
      <div className="row between">
        <small>{title}</small>
        <CopyButton value={value} />
      </div>
      <Code value={value} />
    </div>
  );
}
export function Status({ kind }: { kind: string }) {
  const { t } = useLab();
  const text = {
    success: t("Success", "成功"),
    schema_error: t("Output mismatch", "输出不匹配"),
    error: t("Error", "请求错误"),
    timeout: t("Timeout", "超时"),
    cancelled: t("Cancelled", "已取消"),
    tool_error: t("Tool error", "工具错误"),
    rpc_error: t("RPC error", "协议错误"),
    input_required: t("Input required", "需要输入"),
  }[kind];
  return (
    <span
      className={
        "tag " +
        (kind === "success"
          ? "good"
          : kind === "cancelled" || kind === "input_required"
            ? "amber"
            : "bad")
      }
    >
      {kind === "success" ? <Check /> : <CircleAlert />}
      {text || kind}
    </span>
  );
}
