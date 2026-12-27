import { defineConfig } from "@playwright/test";
const port = Number(process.env.MCP_TEST_PORT || 48739);
const baseURL = "http://127.0.0.1:" + port;
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  fullyParallel: false,
  reporter: "list",
  timeout: 30000,
  use: {
    baseURL,
    locale: "en-US",
    colorScheme: "light",
    channel: process.env.PW_CHANNEL || undefined,
  },
  webServer: {
    command: "node lib/src/server.js",
    env: {
      PORT: String(port),
      MCP_LAB_CONFIG: "examples/servers.example.json",
    },
    url: baseURL,
    timeout: 15000,
    reuseExistingServer: false,
  },
});
