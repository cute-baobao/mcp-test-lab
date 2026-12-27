import React from "react";
import { Braces, X } from "lucide-react";
import { IconButton, Select, useLab, pretty } from "./shared.js";
import { fieldType, type FieldSchema, type ObjectSchema } from "./forms.js";

export function Arguments({
  schema,
  values,
  onChange,
}: {
  schema: ObjectSchema;
  values: Record<string, string | undefined>;
  onChange: (values: Record<string, string | undefined>) => void;
}) {
  const { t, data, msg } = useLab();
  const entries = Object.entries<FieldSchema>(schema.properties || {});
  if (!entries.length)
    return (
      <div className="empty small">
        <Braces />
        <strong>{t("No declared fields", "没有声明字段")}</strong>
        <p>
          {t(
            "Use JSON to supply custom arguments.",
            "可在 JSON 中填写自定义参数。",
          )}
        </p>
      </div>
    );
  return (
    <div className="fields">
      {entries.map(([key, property]) => {
        const s = property || {};
        const required =
          Array.isArray(schema.required) && schema.required.includes(key);
        const kind = fieldType(s);
        const value = Object.hasOwn(values, key) ? values[key] : undefined;
        const update = (v?: string) => onChange({ ...values, [key]: v });
        const args = {
          value: value ?? "",
          onChange: (
            e: React.ChangeEvent<
              HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
            >,
          ) => update(e.target.value),
          "aria-label": key,
          spellCheck: false,
          autoComplete: "off",
        };
        const type =
          kind === "enum"
            ? "enum"
            : Array.isArray(s.type)
              ? s.type.join(" | ")
              : typeof s.type === "string"
                ? s.type
                : "JSON";
        const options = kind === "enum" ? (s.enum ?? []) : [true, false];
        return (
          <div className="field parameter" key={key}>
            <div className="row between">
              <label htmlFor={"arg-" + key}>
                <span className="arg-name">{key}</span>
                {required && (
                  <span className="required" title={t("Required", "必填")}>
                    {" "}
                    *
                  </span>
                )}
              </label>
              <div className="row tight">
                {value !== undefined && !required && (
                  <IconButton
                    label={t("Omit ", "不传 ") + key}
                    onClick={() => update(undefined)}
                  >
                    <X />
                  </IconButton>
                )}
                <code>{type}</code>
              </div>
            </div>
            {kind === "enum" || kind === "boolean" ? (
              <Select {...args} id={"arg-" + key}>
                <option value="">{t("Select a value", "请选择")}</option>
                {options.map((v, index) => (
                  <option key={index} value={pretty(v)}>
                    {typeof v === "string" ? v : pretty(v)}
                  </option>
                ))}
              </Select>
            ) : kind === "json" ||
              (kind === "string" &&
                (value?.includes("\n") || s.format === "multiline")) ? (
              <textarea
                id={"arg-" + key}
                {...args}
                rows={4}
                placeholder={
                  kind === "json" ? (s.type === "array" ? "[]" : "{}") : ""
                }
              />
            ) : (
              <input
                id={"arg-" + key}
                {...args}
                type={kind === "string" ? "text" : "number"}
                step={kind === "integer" ? 1 : "any"}
                placeholder={
                  typeof s.examples?.[0] === "string"
                    ? s.examples[0]
                    : required
                      ? t("Required", "必填")
                      : t("Optional", "选填")
                }
              />
            )}
            {typeof s.description === "string" && (
              <small>
                {data.session?.demo ? msg(s.description) : s.description}
              </small>
            )}
          </div>
        );
      })}
    </div>
  );
}
