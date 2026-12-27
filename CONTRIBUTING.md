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
npm run check:source
npm run check:audit
npm run check
npm run test:package
npm run cases -- examples/smoke.json --demo
npx playwright install chromium --only-shell
npm run test:e2e
```

`npm run test:package` packs the app and installs it in a clean temporary directory to exercise the CLI and bundled UI. It does not publish.

`npm run test:package` 生成压缩包，在独立临时目录安装并验证命令行和预构建界面。该命令不会发布软件包。

`npm run check` checks formatting and TypeScript types, runs Node tests and builds the application. Browser tests use that build and start a separate local server. Set `MCP_TEST_PORT` if port 48739 is in use.

`npm run check` 会检查格式和 TypeScript 类型、运行 Node 测试并构建应用。浏览器测试使用该构建并启动独立的本地服务。若 48739 端口被占用，可设置 `MCP_TEST_PORT`。

## Project layout · 项目结构

Write Node and browser code in TypeScript. Use `.ts` for modules and `.tsx` for JSX. Run `npm run typecheck` for strict TypeScript checks across source, tests and scripts. The Node build emits ESM to `lib/`, so relative imports in TypeScript use the emitted `.js` extension. Vite builds the dashboard into `dist/`. Run `npm run build` before invoking `node lib/bin/mcp-test-lab.js` directly.

Node 和浏览器代码均使用 TypeScript。模块用 `.ts`，含 JSX 的组件用 `.tsx`。运行 `npm run typecheck` 对源码、测试和脚本执行严格类型检查。Node 代码编译到 `lib/`，相对导入使用编译后的 `.js` 后缀。Vite 将调试台构建到 `dist/`。直接执行 `node lib/bin/mcp-test-lab.js` 前，先运行 `npm run build`。

| Path                                                                          | Responsibility / 职责                                                                      |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `src/ui/`                                                                     | Browser workspace, editor, schema validation and history / 工作台、编辑、校验及历史        |
| `src/server.ts`, `src/common.ts`, `src/profiles.ts`                           | Loopback API, connection boundaries and stdio allowlist / 本机 API、连接约束与本地命令配置 |
| `src/mcp.ts`                                                                  | MCP negotiation, transport, discovery and requests / MCP 协商、传输、目录与请求            |
| `src/oauth.ts`, `src/lab.ts`, `src/daily.ts`                                  | PKCE, token lifecycle and scheduled probes / 授权、令牌管理与定时探测                      |
| `src/cli.ts`, `src/cli-schema.ts`, `src/cases.ts`, `examples/`, `src/demo.ts` | CLI, fixtures and local demo / 命令行、示例和本地服务                                      |
| `scripts/macos/`                                                              | macOS launchers and login setup / macOS 启动和登录设置                                     |
| `test/`, `e2e/`                                                               | Node and browser scenarios / Node 与浏览器测试                                             |

## CI and npm releases · 自动检查与发布

[CI](.github/workflows/ci.yml) checks pull requests and pushes to `main`. Running it manually only tests the build.

- The source check scans tracked paths, common credential formats, lockfile sources and the npm examples in both READMEs. Treat it as a partial check. Review sensitive changes yourself.
- CI rejects known vulnerabilities at low severity or above, verifies registry signatures and available attestations, runs tests on Node 22/24/26 and checks the browser on Node 24. A clean installation also audits the dependency versions npm actually resolves.
- CI builds one tarball, checks its contents, previews publication and installs that exact file on Linux, macOS and Windows. Only a successful push at the tip of `main` can publish. The `npm` environment allows the main branch only. The publish job uses npm Trusted Publishing with OIDC and provenance, with no repository checkout or npm token.
- Each new commit defaults to the next patch after npm's `latest`. To choose a higher stable version, update the manifest and lockfile together with `npm version --no-git-tag-version X.Y.Z`. CI sets the version and `mcpTestLabCommit` in its temporary package. It never commits back. The repository version sets a minimum. Consult npm for the current release.
- If a run fails, inspect the failed job, correct the issue or rerun it after a transient failure. Superseded commits and a rerun of the current published commit do not create an extra release. If publication succeeded but verification failed, compare the public version and integrity with the run before retrying.

[工作流](.github/workflows/ci.yml) 会检查 PR 和推送到 `main` 的提交。手动运行只做检查。

- 检查 Git 跟踪的文件、常见凭证格式、锁文件依赖来源和两份 README 中的 npm 命令。自动检测覆盖有限，涉及敏感信息的改动仍需人工核对。
- 发现低危及以上已知漏洞就阻止发布。CI 验证依赖签名及可用的来源证明，在 Node 22、24、26 上运行测试，并用 Node 24 验证浏览器。安装测试会再审计一次用户实际安装的依赖版本。
- CI 构建一份压缩包，检查文件清单、预演发布，并在 Linux、macOS 和 Windows 上校验和安装同一份文件。只有仍处于 `main` 最新位置且通过检查的推送才能发布。`npm` 环境只允许 main 分支，发布任务通过 OIDC 获得短期权限并附带来源证明，不签出仓库，也不保存 npm 令牌。
- 默认在 npm 的 `latest` 基础上递增补丁号。需要指定更高正式版本时，运行 `npm version --no-git-tag-version X.Y.Z`，一起提交清单和锁文件。CI 只在临时包中设置版本和 `mcpTestLabCommit`，不向仓库回写。仓库版本是下限，实际版本以 npm 为准。
- 失败后查看对应任务，修复问题或在临时故障恢复后重新运行。已有更新提交时跳过旧提交，重跑当前已发布的提交也不会重复发版。如果上传成功但校验失败，先核对公开版本和完整性再重试。
