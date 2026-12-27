import { createInterface } from "node:readline";
import { demoPeer } from "./demo-rpc.js";

const reply = demoPeer();
const emit = (value: unknown) =>
  process.stdout.write(JSON.stringify(value) + "\n");
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on("line", async (line) => {
  try {
    const result = await reply(JSON.parse(line), emit);
    if (result) emit(result);
  } catch {
    emit({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "Parse error" },
    });
  }
});
