import { Validator } from "@cfworker/json-schema";

// Server-provided schemas can include costly regular expressions or recursion.
// This worker is short-lived and bounded by the caller.
self.onmessage = ({ data: { schema, value } }) => {
  try {
    const draft = String(schema.$schema || "").includes("draft-07")
      ? "7"
      : "2020-12";
    const result = new Validator(schema, draft, false).validate(value);
    const last = result.errors.at(-1);
    self.postMessage(
      result.valid
        ? null
        : !last
          ? "Invalid input."
          : last.instanceLocation + " · " + last.error,
    );
  } catch {
    self.postMessage("Unsupported or incomplete JSON Schema.");
  }
};
