// Isolate server-supplied patterns and recursive schemas from the SDK event loop.
import { parentPort, workerData } from "node:worker_threads";
import { Validator } from "@cfworker/json-schema";

if (!parentPort) throw new Error("Schema validator requires a worker thread.");
const { schema, value } = workerData;
try {
  const dialect =
    schema.$schema || "https://json-schema.org/draft/2020-12/schema";
  const draft = /^https?:\/\/json-schema\.org\/draft-07\/schema#?$/.test(
    dialect,
  )
    ? "7"
    : /^https?:\/\/json-schema\.org\/draft\/2020-12\/schema#?$/.test(dialect)
      ? "2020-12"
      : null;
  if (!draft || schema.type !== "object") throw new Error();
  const result = new Validator(schema, draft, false).validate(value);
  // Do not echo values or schema text in diagnostics.
  parentPort.postMessage(result.valid ? "valid" : "invalid");
} catch {
  parentPort.postMessage("unsupported");
}
