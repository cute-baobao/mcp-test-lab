# Contributing · 参与贡献

## English

For bugs, include the transport, protocol, steps and expected result. Start with the [local demo](README.md#quick-start) if possible. Use the [issue forms](https://github.com/cute-baobao/mcp-test-lab/issues/new/choose) for bugs or ideas. Report security concerns using [SECURITY.md](SECURITY.md).

1. Fork the repository and create a focused branch from `main`.
2. Use Node.js 22.12 or newer and run `npm ci`. Run `npm start` to try the UI. After changing client code, run `npm run build` and reload the page. Restart Node after server changes.
3. Add a regression test using a local peer and synthetic data. Never commit private headers, exported cases from production, credentials or private servers.
4. Run the checks below. Include relevant results and, for UI changes, sanitized screenshots. Keep both READMEs and interface languages in sync.
5. Open a pull request. Describe any change to authentication, storage, network access or tool execution.

## 中文

反馈问题时请附传输方式、协议、复现步骤和预期结果。尽量先用[本地示例](README.zh-CN.md#快速开始)复现。问题或功能建议可用 [Issue 模板](https://github.com/cute-baobao/mcp-test-lab/issues/new/choose)，安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

1. Fork 仓库，从 `main` 新建只解决一个问题的分支。
2. 使用 Node.js 22.12 或更新版本，执行 `npm ci`。执行 `npm start` 体验界面。修改前端后运行 `npm run build` 再刷新网页，修改服务端后重启 Node。
3. 用本地服务与模拟数据添加回归测试。请勿提交真实请求头、生产环境导出的用例、凭证或私有服务配置。
4. 运行下方检查，说明相关结果。界面改动请附脱敏截图，同步维护中英文文档与界面。
5. 创建 Pull Request，说明是否影响授权、存储、网络访问或工具执行。

## Checks · 检查命令

```sh
npm run check
npm run test:package
npm run cases -- examples/smoke.json --demo
npx playwright install chromium --only-shell
npm run test:e2e
```

`npm run test:package` packs the app and installs it in a clean temporary directory to exercise the CLI and bundled UI. It does not publish.

`npm run test:package` 生成压缩包，在独立临时目录安装并验证命令行和预构建界面。该命令不会发布软件包。

`npm run check` runs formatting checks, Node tests and a production build. Browser tests use that build and start a separate local server. Set `MCP_TEST_PORT` if port 48739 is in use.

`npm run check` 会检查格式、运行 Node 测试并构建前端。浏览器测试使用该构建并启动独立的本地服务。若 48739 端口被占用，可设置 `MCP_TEST_PORT`。

## Project layout · 项目结构

| Path                                       | Responsibility / 职责                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `main.jsx`, `ui/`, `style.css`             | Browser workspace, editor, schema validation and history / 工作台、编辑、校验及历史        |
| `server.mjs`, `common.mjs`, `profiles.mjs` | Loopback API, connection boundaries and stdio allowlist / 本机 API、连接约束与本地命令配置 |
| `mcp.mjs`                                  | MCP negotiation, transport, discovery and requests / MCP 协商、传输、目录与请求            |
| `oauth.mjs`, `lab.mjs`, `daily.mjs`        | PKCE, token lifecycle and scheduled probes / 授权、令牌管理与定时探测                      |
| `cases.mjs`, `examples/`, `demo.mjs`       | CLI, fixtures and local demo / 命令行、示例和本地服务                                      |
| `test/`, `e2e/`                            | Node and browser scenarios / Node 与浏览器测试                                             |
