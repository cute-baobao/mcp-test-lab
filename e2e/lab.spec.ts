import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { demoServer } from "../src/demo.js";

const button = (
  page: import("@playwright/test").Page | import("@playwright/test").Locator,
  name: string | RegExp,
) => page.getByRole("button", { name, exact: true });
const click = (
  page: import("@playwright/test").Page | import("@playwright/test").Locator,
  name: string | RegExp,
) => button(page, name).click();
const errors = new WeakMap();

test.beforeEach(async ({ page }) => {
  const issues: string[] = [];
  errors.set(page, issues);
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("Failed to load resource"))
      issues.push(m.text());
  });
  await page.goto("/");
  await expect(button(page, "Open demo")).toBeEnabled();
});
test.afterEach(async ({ page, request, baseURL }) => {
  const headers = { "X-MCP-Lab": "1", Origin: baseURL! };
  const state = await (await request.get("/api/state", { headers })).json();
  if (state.session || state.pending)
    await request.post("/api/action", {
      headers,
      data: {
        action: state.pending ? "cancel" : "disconnect",
        connectionId: state.connectionId,
      },
    });
  expect(errors.get(page)).toEqual([]);
});

test("discover, form, JSON, wire messages, history and case export", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: "test-results/connect.png", fullPage: true });
  await click(page, "Open demo");
  await expect(button(page, "calculate")).toBeVisible();
  await click(page, "Run tool");
  await expect(page.getByText("Success", { exact: true })).toBeVisible();
  await expect(page.locator(".preview")).toContainText("42");
  await page.screenshot({ path: "test-results/workspace.png", fullPage: true });
  await click(page, "中文");
  await expect(page.getByText("左操作数")).toBeVisible();
  await page.screenshot({
    path: "test-results/workspace-zh.png",
    fullPage: true,
  });
  await click(page, "EN");
  await click(page, "Schema");
  await expect(page.getByRole("dialog")).toContainText("outputSchema");
  await page.keyboard.press("Escape");
  await page
    .getByLabel("operation", { exact: true })
    .selectOption({ label: "divide" });
  await page.getByLabel("b", { exact: true }).fill("0");
  await click(page, "Run tool");
  await expect(page.getByText("Tool error", { exact: true })).toBeVisible();
  await click(page, "Request");
  await expect(page.locator(".result-body")).toContainText("tools/call");
  await click(page, "echo");
  await click(page.locator(".request"), "JSON");
  await page
    .getByLabel("JSON", { exact: true })
    .fill('{"message":"你好！","uppercase":true}');
  await click(page, "Run tool");
  await expect(page.locator(".preview")).toContainText("你好！");
  await click(page, "Form");
  await expect(page.getByLabel("message", { exact: true })).toHaveValue(
    "你好！",
  );
  await page.getByRole("button", { name: /History/ }).click();
  await expect(page.locator(".timeline-row")).toHaveCount(3);
  page.once("dialog", (d) => d.accept());
  const downloading = page.waitForEvent("download");
  await click(page, "Export cases");
  const file = await downloading;
  const cases = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(cases).toHaveLength(3);
  expect(cases[0].params.arguments.a).toBe(24);
  expect(cases[0].params._meta).toBeUndefined();
  await page.locator(".timeline-row").last().click();
  await click(page, "Load in workspace");
  await expect(page.getByLabel("JSON-RPC", { exact: true })).toHaveValue(
    /calculate/,
  );
  await expect(page.locator("nav")).toContainText("3");
  await click(page, "Disconnect");
  await click(page.getByRole("dialog"), "Disconnect");
  await expect(button(page, "Open demo")).toBeVisible();
});
test("input validation, error viewer, resources, prompts, cancellation and custom RPC", async ({
  page,
}) => {
  await click(page, "Open demo");
  await click(page, "wait");
  await page.getByLabel("seconds", { exact: true }).fill("100");
  await click(page, "Run tool");
  await expect(page.getByRole("alert")).toContainText(/30|maximum/);
  await page.getByLabel("seconds", { exact: true }).fill("8");
  await click(page, "Run tool");
  await click(page, "Cancel request");
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  await click(page, "guide");
  await click(page, "Read resource");
  await expect(page.locator(".preview")).toContainText("Try calculate");
  await click(page, "greeting");
  await page.getByLabel("name", { exact: true }).fill("Kai");
  await click(page, "Read resource");
  await expect(page.locator(".preview")).toContainText("Hello, Kai!");
  await click(page, "summarize");
  await page.getByLabel("text", { exact: true }).fill("My test prompt");
  await click(page, "Get prompt");
  await expect(page.locator(".preview")).toContainText("My test prompt");
  await page.getByLabel("Search catalog").fill("custom");
  await click(page, "Custom request");
  await page
    .getByLabel("JSON-RPC", { exact: true })
    .fill('{"method":"not/provided","params":{}}');
  await click(page, "Send request");
  await expect(page.locator(".response")).toContainText("RPC error");
  await expect(page.locator(".response")).toContainText("-32601");
});
test("local OAuth authorization and refresh", async ({ page }) => {
  await click(page, "Try the OAuth flow");
  await click(page, "OAuth");
  await expect(page.locator(".stats")).toContainText("demo");
  await click(page, "Refresh now");
  await expect(page.locator(".entries")).toContainText("Both tokens rotated");
  await click(page, "Workspace");
  await click(page, "Run tool");
  await expect(page.locator(".preview")).toContainText("42");
});
test("stdio example, Chinese, dark mode and responsive sizing", async ({
  page,
}) => {
  await click(page, "stdio");
  await click(page, "Connect");
  await expect(button(page, "calculate")).toBeVisible();
  await click(page, "中文");
  await click(page, "运行工具");
  await expect(page.locator(".preview")).toContainText("42");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({
    path: "test-results/stdio-zh.png",
    fullPage: true,
  });
  await click(page, "深色模式");
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [320, 650],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: "test-results/dark-" + width + ".png",
      fullPage: true,
    });
  }
  await expect(page.locator("header")).toHaveCount(1);
  await page.locator(".preview").scrollIntoViewIfNeeded();
  await expect(page.locator(".preview")).toBeInViewport();
  await page.screenshot({ path: "test-results/mobile-response.png" });
  await click(page, "浏览目录");
  await click(page, "echo");
  await click(page, "运行工具");
  await expect(page.locator(".preview")).toContainText("Hello, MCP!");
});
test("direct connection sends credentials, receives resource events and confirms custom requests", async ({
  page,
}) => {
  const peer = await demoServer();
  const received: Record<string, unknown>[] = [];
  peer.server.on("request", (req) => {
    if (req.method === "POST")
      received.push({
        url: req.url,
        key: req.headers["x-api-key"],
        token: req.headers.authorization,
      });
  });
  try {
    await page
      .getByLabel("Server URL")
      .fill(peer.origin + "/demo?user=sample-query");
    await page.getByLabel("Authentication").selectOption("bearer");
    await page
      .getByLabel("Bearer Token", { exact: true })
      .fill("sample-bearer");
    await page.locator("summary").click();
    await page.getByLabel("Protocol negotiation").selectOption("legacy");
    await page
      .getByLabel("Custom headers (JSON)")
      .fill('{"X-API-Key":"sample-header"}');
    await click(page, "Connect");
    await expect(button(page, "calculate")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("sample-query");
    expect(received.length).toBeGreaterThan(4);
    expect(
      received.every(
        (r) =>
          r.key === "sample-header" &&
          r.token === "Bearer sample-bearer" &&
          r.url === "/demo?user=sample-query",
      ),
    ).toBe(true);
    await click(page, "Server details");
    await expect(page.getByRole("dialog")).toContainText("initialize");
    await page.keyboard.press("Escape");
    await page.getByLabel("Search catalog").fill("resources/subscribe");
    await click(page, "resources/subscribe");
    const raw = page.getByLabel("JSON-RPC", { exact: true });
    await raw.fill(
      '{"method":"resources/subscribe","params":{"uri":"lab://guide"}}',
    );
    await click(page, "Send request");
    await expect(page.locator(".response")).toContainText("Success");
    await page.getByRole("button", { name: /Events/ }).click();
    const event = page
      .locator(".timeline-row")
      .filter({ hasText: "notifications/resources/updated" });
    await event.click();
    await expect(page.locator(".timeline-detail")).toContainText("lab://guide");
    await click(page, "Clear");
    await expect(page.locator(".timeline-row")).toHaveCount(0);
    await click(page, "Workspace");
    await raw.fill(
      '{"method":"vendor/test","params":{"name":{"invalid":true}}}',
    );
    const count = received.length;
    await click(page, "Send request");
    await expect(page.getByRole("dialog")).toContainText("vendor/test");
    expect(received).toHaveLength(count);
    await click(page, "Send now");
    await expect(page.locator(".response")).toContainText("RPC error");
    await page.getByRole("button", { name: /History/ }).click();
    await expect(page.locator(".timeline-row")).toHaveCount(2);
    await click(page, "Reconnect");
    await expect(button(page, "calculate")).toBeVisible();
    await page.getByRole("button", { name: /History/ }).click();
    await expect(page.locator(".timeline-row")).toHaveCount(0);
  } finally {
    peer.server.close();
    peer.server.closeAllConnections();
  }
});
