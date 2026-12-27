# MCP Test Lab

[![npm](https://img.shields.io/npm/v/mcp-test-lab)](https://www.npmjs.com/package/mcp-test-lab)
[![CI](https://github.com/cute-baobao/mcp-test-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/cute-baobao/mcp-test-lab/actions/workflows/ci.yml)
[![MIT 许可证](https://img.shields.io/badge/license-MIT-007661)](LICENSE)
[![Node.js 22.12+](https://img.shields.io/badge/Node.js-22.12%2B-326c40)](https://nodejs.org/)

[English](README.md) · **简体中文** · [快速开始](#快速开始) · [回归测试](#回归测试) · [参与贡献](CONTRIBUTING.md)

一个本地运行的开源 **MCP 测试工具与调试客户端**。连接 Model Context Protocol 服务，浏览工具，填写参数，发送请求，检查 JSON-RPC 原文。调试完成后，可以导出用例，在命令行和 CI 中重复验证。体验本地示例无需模型、API 账号或浏览器扩展。

## 快速开始

需要 [Node.js](https://nodejs.org/) **22.12 或更新版本**和 npm。在任意目录运行下方命令，无需克隆仓库或全局安装。

```sh
npx mcp-test-lab
```

首次运行时，npx 可能会提示安装软件包，核对包名后确认。桌面环境下会自动打开浏览器。如果没有弹出窗口，请打开终端中显示的网址。

打开 [127.0.0.1:47831](http://127.0.0.1:47831)，点击 **打开示例 → calculate → 运行工具**。调试台会向内置服务发送真实的 MCP 请求，示例数据在本机生成。默认参数会得到 **24 + 18 = 42**。

- **预览**展示文本、结构化结果、提示词和支持的内嵌图片或音频。**JSON** 展示响应原文。**请求**展示 SDK 实际发送的消息和请求 ID。
- 将 `operation` 改为 `divide`、`b` 改为 `0`，可以看到工具错误。选择 `fail` 并将 `kind` 改为 `rpc`，可以看到 JSON-RPC 错误。运行 `wait`，可在**事件**中查看进度，或中途取消。
- 在编辑器按 **Ctrl/⌘ + Enter** 发送请求。右上角可切换中英文或明暗主题。在终端按 **Ctrl+C** 停止服务。

用 `--port` 指定端口，用 `--no-open` 关闭自动打开浏览器。使用 `@latest` 获取最新版，或使用 `@2.0.0` 固定版本。

```sh
npx mcp-test-lab --port 47833 --no-open
npx mcp-test-lab --help
npx mcp-test-lab@latest
```

![在 MCP Test Lab 中文界面中调用 calculate 工具，查看类型化参数和结果 42](docs/workspace-zh.png)

## 能测试什么

| 功能     | 具体操作                                                                                                             |
| -------- | -------------------------------------------------------------------------------------------------------------------- |
| 服务发现 | 查看服务标识、协商后的协议版本、能力和捕获的握手消息。自动读取分页目录，支持搜索。                                   |
| 工具     | `tools/list`、`tools/call`，按类型填写表单或编辑 JSON，校验输入和输出 Schema，查看进度、设置超时、取消请求。         |
| 资源     | `resources/list`、`resources/templates/list`、展开 URI 模板和 `resources/read`。旧版协议支持时可测试订阅与取消订阅。 |
| 提示词   | `prompts/list`、`prompts/get`、`completion/complete`。获取提示词只返回消息，不调用模型。                             |
| JSON-RPC | 编辑方法名和参数，粘贴请求，发送通知或测试扩展方法。提供旧版 `ping`、`logging/setLevel` 等预设。                     |
| 排查问题 | 同时查看 HTTP 状态、耗时、协议错误和工具层 `isError`，检查通知和日志，从历史载入请求后继续修改。                     |
| OAuth    | 授权码与 PKCE S256、动态注册或公共 Client ID、刷新策略、令牌轮换测试和可选的系统钥匙串。                             |

## 连接自己的服务

### Streamable HTTP 或旧版 SSE

1. 选择 **Streamable HTTP** 或 **SSE**，输入完整的服务地址。支持 HTTPS 或指向 `localhost`、`127.0.0.1`、`[::1]` 的本机 HTTP。服务路径可以自定义。
2. 选择**无认证**、**Bearer Token** 或 Streamable HTTP 下的 **OAuth 2.1 · PKCE**。Bearer 只填写令牌值。直接连接时可在**高级设置**中填写字符串形式的自定义请求头，例如 `{"X-API-Key":"example"}`。客户端负责设置传输及授权请求头，禁止请求自动跳转。建议用请求头传递凭证，避免写进 URL。
3. 点击**连接服务**。调试台会自动读取目录，运行工具需要主动发起。点击服务名旁的信息按钮查看详情，点击**刷新目录**重新获取列表。某一类目录读取失败，其他目录仍可继续使用。

项目使用[官方 TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) 协商协议。**自动**模式先尝试 [2026-07-28 服务发现](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports)，在对端支持时回退到[旧版初始化流程](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)。如果旧服务忽略或拒绝探测，可切换到**旧版**。也可以固定 **2026-07-28**，单独验证新版端点。独立的旧版 HTTP+SSE 连接使用旧版协议。

### 本地 stdio

通过 npx 启动时，选择 **stdio → lab-stdio → 连接服务** 即可体验内置示例。要测试自己的服务，把经过检查的命令写入 `~/.mcp-test-lab/servers.local.json`，也可以显式指定配置文件。

```sh
npx mcp-test-lab --config ./servers.local.json
```

npx 不会自动加载当前目录的命令。下方是自定义配置示例，将 `./my-server.mjs` 换成自己的服务路径。从源码运行时，默认读取仓库目录的 `servers.local.json`，可先复制 [servers.example.json](servers.example.json) 体验内置服务。

```json
{
  "mcpServers": {
    "my-server": {
      "command": "node",
      "args": ["./my-server.mjs"]
    }
  }
}
```

每个配置可填写 `command`、参数数组 `args`、可选的字符串环境变量 `env` 及相对于配置文件的工作目录 `cwd`。设置 `MCP_LAB_CONFIG` 可指定其他配置路径。网页只接收配置名称。子进程拥有当前系统用户的权限，请先核实命令。自动模式下 SDK 可能启动额外的探测进程。对于仅需启动一次的旧服务，可选择旧版模式。

### OAuth 和定时探测

**体验 OAuth 授权流程**会启动本地授权示例，访问令牌有效期为 45 秒。连接其他服务时，填写不含查询参数或片段的 MCP 地址、用空格分隔的授权范围，必要时填写可信签发方地址。调试台会检查受保护资源元数据和 OAuth 或 OpenID 发现文档。跨域签发方须显式配置，授权、令牌和注册端点必须与签发方同源。

公共 Client ID 留空时尝试动态注册。手动注册时，回调地址须与界面完全一致，默认是 `http://127.0.0.1:47831/callback`，客户端认证方式为 `none`。授权窗口有效期十分钟，无需客户端密钥。只签发访问令牌的服务也可以调用工具。

通过 **OAuth** 页验证授权或立即刷新。默认手动模式，可选到期前刷新、只读探测收到 401 后刷新、按本地时间每日巡检。自动探测只读取 MCP 元数据，不会重放工具调用。严格轮换测试要求服务端实行令牌轮换，可能导致整个授权被撤销，请使用独立测试账号。详见 [OAuth 调试与巡检](docs/oauth.md#中文)。

## 发送自定义请求

在本地示例里选择 **JSON-RPC → 自定义请求**，粘贴下方内容。客户端负责填写 `jsonrpc`、请求 ID 和协议元数据。也可以粘贴完整请求，已有 ID 会由 SDK 重新分配。

```json
{
  "method": "tools/call",
  "params": {
    "name": "calculate",
    "arguments": { "a": 24, "operation": "add", "b": 18 }
  }
}
```

使用 `notifications/…` 方法时勾选**发送通知**，此时不等候 JSON-RPC 响应。需要再次握手可点击**重新连接**。要测试非法参数，可在工具的 JSON 编辑器中关闭**校验参数**。SDK 仍会遵循协商后的协议规则。只读标签来自服务端声明，仅供参考。

## 回归测试

一条命令运行[内置的 6 个用例](examples/smoke.json)，无需浏览器或已启动的工作台。

```sh
npx mcp-test-lab cases --demo
```

进入**历史**，展开一条记录可载入请求，不会自动发送。点击**导出用例**可按发送顺序下载 JSON 数组。导出不包含连接配置和响应正文，但会保留请求参数，重放前请检查敏感数据和操作影响。可以断言返回类型，也可用 [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) 路径核对响应中的具体值。

```json
[
  {
    "name": "加法",
    "method": "tools/call",
    "params": {
      "name": "calculate",
      "arguments": { "a": 24, "operation": "add", "b": 18 }
    },
    "expect": {
      "kind": "success",
      "equals": { "/result/structuredContent/value": 42 }
    }
  }
]
```

```sh
npx mcp-test-lab cases mcp-cases.json --url http://127.0.0.1:3000/mcp
npx mcp-test-lab cases mcp-cases.json --url http://127.0.0.1:3000/sse --sse
npx mcp-test-lab cases mcp-cases.json --stdio lab-stdio
```

- 远程令牌通过 `MCP_LAB_BEARER` 设置，自定义请求头通过 `MCP_LAB_HEADERS` 传 JSON 对象。在 CI 中请使用密钥管理。可选的 `--protocol` 支持 `auto`、`legacy` 或 `modern`。
- 每个文件按顺序执行 1–200 个请求。`timeout` 单位为毫秒，范围 1,000–300,000，默认 30,000。可选字段还包括 `progress` 和 `notification`。
- 可以预期 `success`（默认）、`tool_error`、`rpc_error` 或 `input_required`。超时、取消和传输错误导出后默认要求下次重跑成功。提交回归用例前请核实预期。
- 退出码 **0** 表示全部通过，**1** 表示请求或断言未通过，**2** 表示配置或启动失败。命令行输出名称、状态、耗时和失败路径，不打印请求或响应正文。

## 本地数据和边界

面板仅监听 IPv4 回环地址。一个 Node 进程在多个标签页间共享一个活动连接。需要独立连接时请使用不同的端口。**请勿将面板公开部署或通过隧道对外开放。** 同机程序可能访问本地接口。请阅读[安全说明](SECURITY.md)。

- 请求历史只保留在当前标签页，最多 50 条，另有大小限制，刷新页面即清空。最近的服务通知和 OAuth 日志保存在 Node 内存中。断开或重连会重置工作台。
- 直接连接的凭证只保存在内存。仅手动选择保存的 HTTPS OAuth 授权会进入系统钥匙串。每日计划和最近 30 次检查结果存放在 `~/.mcp-test-lab/.state/`，从源码启动时存放在仓库的 `.state/`。浏览器仅持久化语言与主题偏好。
- 本地 API 请求上限为 1 MiB，非流式 HTTP 响应上限为 10 MiB。目录遇到重复游标或单类达到 100 页时会停止，可用 JSON-RPC 单独检查每一页。
- 项目用于手动调试与回归测试，不运行模型，不自动处理采样或用户信息收集请求，也不承诺覆盖所有可选扩展。取消无法撤销已经完成的操作。

## 常见问题

| 现象                      | 建议检查                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------- |
| HTTP 401 / 403            | 核实令牌、授权范围与签发方。刷新或重新授权，确认操作影响后再决定是否重发。            |
| HTTP 404 / 405 或发现超时 | 核实完整路径、传输方式与协议版本。旧服务可尝试旧版初始化。                            |
| 缺少工具                  | 检查声明能力、目录告警、分页和授权范围。手动发送 `tools/list` 查看原始结果。          |
| 找不到 stdio 配置         | 核实文件路径，重启调试台，检查命令是否在 PATH 内。子进程的 stdout 只能输出 MCP 消息。 |
| 端口被占用                | 使用 `--port 47833` 并重新登记 OAuth 回调。钥匙串按端口区分授权。                     |

## 开发与贡献

[自动检查与发布](CONTRIBUTING.md)介绍依赖审计、跨平台安装验证和 `main` 自动发布规则。

需要修改源码时，可按以下步骤启动。使用 nvm 时可在仓库目录执行 `nvm install`。macOS 也可双击 [启动 MCP Test Lab.command](启动%20MCP%20Test%20Lab.command)。

```sh
git clone https://github.com/cute-baobao/mcp-test-lab.git
cd mcp-test-lab
npm ci
npm start
```

```sh
npm run check:source
npm run check:audit
npm run check
npm run test:package
npx playwright install chromium --only-shell
npm run test:e2e
```

检查包括代码格式、Node 测试和生产构建。浏览器测试覆盖中英文、示例请求、错误、取消、历史、OAuth 与 stdio。项目结构见[贡献指南](CONTRIBUTING.md)。欢迎[反馈问题或建议功能](https://github.com/cute-baobao/mcp-test-lab/issues/new/choose)。

项目采用 [MIT 许可证](LICENSE)。构建后可在 `dist/third-party-licenses.txt` 查看第三方依赖的许可声明。
