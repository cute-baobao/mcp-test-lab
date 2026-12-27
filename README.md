# MCP Test Lab

[![npm](https://img.shields.io/npm/v/mcp-test-lab)](https://www.npmjs.com/package/mcp-test-lab)
[![CI](https://github.com/cute-baobao/mcp-test-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/cute-baobao/mcp-test-lab/actions/workflows/ci.yml)
[![License MIT](https://img.shields.io/badge/license-MIT-007661)](https://github.com/cute-baobao/mcp-test-lab/blob/main/LICENSE)
[![Node.js 22.12+](https://img.shields.io/badge/Node.js-22.12%2B-326c40)](https://nodejs.org/)

[Website](https://cute-baobao.github.io/mcp-test-lab/) · **English** · [简体中文](https://github.com/cute-baobao/mcp-test-lab/blob/main/README.zh-CN.md) · [Quick start](#quick-start) · [Regression tests](#regression-tests) · [Contributing](https://github.com/cute-baobao/mcp-test-lab/blob/main/CONTRIBUTING.md)

A local, open-source **MCP CLI and optional browser inspector** for coding agents, developers and CI. Discover tools, check schemas, call a tool and replay JSON test cases. The built-in demo works without a model or API key.

## Quick start

### Headless CLI for agents and CI

Use Node.js 22.12+ with npm. Headless discovery and tool calls require MCP Test Lab 2.1.0 or later. Use `npx mcp-test-lab@latest` if your local version is older. The CLI and dashboard share one package. See the [repository skill](https://github.com/cute-baobao/mcp-test-lab/blob/main/.agents/skills/mcp-test-lab/SKILL.md) for the agent workflow.

```sh
npx mcp-test-lab inspect --demo --json
npx mcp-test-lab list tools --demo --json
npx mcp-test-lab call calculate --demo --args '{"a":24,"operation":"add","b":18}' --timeout 5000 --json
npx mcp-test-lab cases --demo --json
```

These commands start no dashboard or browser. The demo starts a temporary loopback MCP server. `inspect` returns handshake methods, server info, negotiated protocol, capabilities and tools. `list tools` follows cursors and returns the advertised schemas without invoking tools. Repeated cursors, more than 100 pages or more than 10,000 entries fail discovery.

`call` looks up a unique tool, checks the JSON object against its input schema (draft 7 or 2020-12, up to 3 seconds for validation), then sends one call. Arguments default to `{}`. Use `--args -` for JSON on stdin. The calculation exits 0.

```json
{
  "command": "call",
  "ok": true,
  "kind": "success",
  "result": {
    "content": [{ "type": "text", "text": "42" }],
    "structuredContent": { "value": 42 }
  }
}
```

An HTTP 200 can carry an RPC error. This command exits 1.

```sh
npx mcp-test-lab call fail --demo --args '{"kind":"rpc"}' --json
```

```json
{
  "command": "call",
  "ok": false,
  "kind": "rpc_error",
  "error": {
    "message": "The server returned a JSON-RPC error.",
    "http": 200,
    "code": -32602
  }
}
```

With `--json`, parse one document from stdout, even on failure. Add `--progress` for numeric progress on stderr. The optional `--timeout` is in milliseconds (1,000–300,000) per operation, including connection and each page. It caps longer case timeouts. SDK negotiation limits can be shorter. A timeout cannot undo work.

| Exit | Meaning                                                                                                                    |
| ---- | -------------------------------------------------------------------------------------------------------------------------- |
| 0    | Successful discovery or call, or all cases matched their expectations.                                                     |
| 1    | Operation failed after connection, including `tool_error`, `rpc_error`, `input_required`, `timeout` or `assertion_failed`. |
| 2    | Invalid command or file, `schema_error`, or setup failure. Connection failures include `phase: "connect"`.                 |

Check `kind` for `auth_error` (HTTP 401/403) or `transport_error` at either stage. A suite reports `result.passed`, `result.failed` and per-case outcomes. A deliberate expected error can pass. Reviewed cases replay requests directly so that negative tests remain possible.

```sh
npx mcp-test-lab list tools --stdio lab-stdio --json
npx mcp-test-lab list resources --demo --json
npx mcp-test-lab list templates --demo --json
npx mcp-test-lab list prompts --demo --json
```

Select exactly one target. For your own service, substitute its endpoint, a listed tool and a reviewed case file. Add `--sse` to `--url` for legacy SSE. For local commands use `--stdio NAME --config FILE` with a trusted profile. Even discovery starts the configured process.

```sh
npx mcp-test-lab inspect --url http://127.0.0.1:3000/mcp --json
npx mcp-test-lab list tools --url http://127.0.0.1:3000/mcp --json
npx mcp-test-lab call calculate --url http://127.0.0.1:3000/mcp --args '{"a":24,"operation":"add","b":18}' --json
npx mcp-test-lab cases mcp-cases.json --url http://127.0.0.1:3000/mcp --json
```

Supply HTTP credentials through `MCP_LAB_BEARER` or a JSON object in `MCP_LAB_HEADERS`. The headless CLI never opens an OAuth login or automatically resends a tool call after authentication failure. Keep secrets out of arguments, case names, pointers and URLs. Successful calls print tool results, which may contain private data. Avoid logging them in CI.

### Optional dashboard

With [Node.js](https://nodejs.org/) **22.12+** and npm, run the following from any directory. No clone, global installation or build step is required.

```sh
npx mcp-test-lab
```

On first use, npx may ask to install the package. Verify its name and confirm. A desktop browser opens automatically when available. Otherwise open the URL printed in the terminal.

Open [127.0.0.1:47831](http://127.0.0.1:47831). Use **Open demo → calculate → Run tool**. The built-in server receives a real MCP request with synthetic data. With the default inputs, **24 + 18 returns 42**.

- **Preview** displays text, structured data, prompts and supported inline images or audio. **JSON** shows the response. **Request** shows the message with the SDK-assigned ID.
- Set `operation` to `divide` and `b` to `0` for a tool error. Choose `fail` with `kind = rpc` for a JSON-RPC error. Try `wait` to inspect progress in **Events** or cancel an in-flight request.
- Press **Ctrl/⌘ + Enter** in the editor to send. Switch languages or light/dark mode in the header. Press **Ctrl+C** in the terminal to stop the server.

Use `--port` to change the port and `--no-open` to skip opening a browser. Use `@latest` to request the latest version or `@2.1.0` to pin it.

```sh
npx mcp-test-lab --port 47833 --no-open
npx mcp-test-lab --help
npx mcp-test-lab@latest
```

![MCP Test Lab showing a local tools/call request with typed arguments and a structured result of 42](https://raw.githubusercontent.com/cute-baobao/mcp-test-lab/main/docs/workspace.png)

## What you can test

| Feature     | Workflow                                                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Discovery   | Inspect server identity, negotiated protocol, capabilities and captured handshake messages. Browse and search paginated catalogs.                      |
| Tools       | `tools/list`, `tools/call`, typed forms, enums, nested JSON, input and output schemas, progress, timeouts and cancellation.                            |
| Resources   | `resources/list`, `resources/templates/list`, URI template expansion and `resources/read`. Test legacy subscribe/unsubscribe where supported.          |
| Prompts     | `prompts/list`, `prompts/get` and `completion/complete`. Getting a prompt returns messages without running a model.                                    |
| JSON-RPC    | Edit method and params, paste a request, send a notification or test a custom method. Presets include legacy `ping` and `logging/setLevel`.            |
| Diagnostics | Compare HTTP status, latency, JSON-RPC errors and tool-level `isError`. Inspect server notifications and load a previous request for editing.          |
| OAuth       | Authorization code with PKCE S256, dynamic registration or a public client ID, refresh policies, rotation checks and optional system keychain storage. |

## Connect your server

### Streamable HTTP or legacy SSE

1. Select **Streamable HTTP** or **SSE** and enter the complete endpoint. HTTPS and loopback HTTP (`localhost`, `127.0.0.1`, `[::1]`) are accepted. The path is configurable.
2. Choose **None**, **Bearer Token** or, for Streamable HTTP, **OAuth 2.1 · PKCE**. Paste a bearer value without the prefix. For direct connections, **Advanced settings** accepts string-valued custom headers such as `{"X-API-Key":"example"}`. Transport and authorization headers are managed by the client. Request redirects are blocked. Prefer headers over secrets in URLs.
3. Select **Connect**. Catalog reads run automatically. Tool execution always starts with a user action. Select the info button to inspect the server and **Refresh catalog** to reload lists. A list error does not hide the other catalogs.

The [official TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) negotiates the protocol. **Auto** tries [2026-07-28 discovery](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports) and falls back to the [legacy handshake](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) when supported. Choose **Legacy** for a server that rejects or ignores probes, or pin **2026-07-28** to test a modern-only endpoint. The separate older HTTP+SSE transport uses legacy mode.

### Local stdio

With npx, choose **stdio → lab-stdio → Connect** to try the built-in example. To use your own server, put reviewed profiles in `~/.mcp-test-lab/servers.local.json` or pass an explicit config file.

```sh
npx mcp-test-lab --config ./servers.local.json
```

The npx command does not auto-load commands from the working directory. Replace `./my-server.mjs` with your local server in this example. When running from source, the default is `servers.local.json` in the repository. Run `MCP_LAB_CONFIG=examples/servers.example.json npm start` from the repository root to use [servers.example.json](https://github.com/cute-baobao/mcp-test-lab/blob/main/examples/servers.example.json) with the bundled stdio server.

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

A profile accepts `command`, an `args` array, optional string-valued `env` and a `cwd` relative to the configuration file. Set `MCP_LAB_CONFIG` to use a different path. Only profile names are offered to the browser. The process runs with your OS permissions. Review every command before connecting. In Auto mode the SDK can start a separate probe process. Choose Legacy for a single launch of a legacy server.

### OAuth and scheduled probes

**Try the OAuth flow** uses a local authorization server with a 45-second access token. For another provider, specify its MCP endpoint without a query or fragment, space-separated scopes and, if needed, its trusted issuer URL. The lab checks protected-resource metadata and OAuth or OpenID discovery. Cross-origin issuers require explicit configuration. Authorization, token and registration endpoints must share the issuer's origin.

Leave the public client ID blank for dynamic registration. Otherwise register the exact displayed callback (default `http://127.0.0.1:47831/callback`) with client authentication method `none`. The authorization window lasts ten minutes. No client secret is required. Access-only grants can still call tools.

Use **OAuth** to verify access or refresh. Manual mode is the default. Optional policies refresh before expiry, refresh after a 401 from a scheduled read-only probe, or check daily in local time. Probes inspect MCP metadata. They never replay your tool calls. Rotation tests expect a rotating provider and can invalidate the entire grant. Use a disposable account. See [OAuth details](https://github.com/cute-baobao/mcp-test-lab/blob/main/docs/oauth.md).

## Send a custom request

Select **JSON-RPC → Custom request** and paste the following into the demo. The client supplies `jsonrpc`, an ID and protocol metadata. You can also paste a full request. Supplied IDs are replaced.

```json
{
  "method": "tools/call",
  "params": {
    "name": "calculate",
    "arguments": { "a": 24, "operation": "add", "b": 18 }
  }
}
```

Select **Notification** for a `notifications/…` method. No JSON-RPC reply is expected. Use **Reconnect** for a fresh handshake. To test invalid inputs, use the tool's JSON editor and disable **Validate input**. The SDK still enforces negotiated protocol rules. A server's read-only hint is advisory.

## Regression tests

Run the [six included cases](https://github.com/cute-baobao/mcp-test-lab/blob/main/examples/smoke.json) in one command. No browser or running dashboard is needed.

```sh
npx mcp-test-lab cases --demo
```

In **History**, expand a request to load it without sending, or choose **Export cases** to download a chronological JSON array. Inspect the arguments for sensitive data and side effects before replay. The export omits connection settings and response bodies. A case can assert an outcome and exact values at [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) paths in the response.

```json
[
  {
    "name": "addition",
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

- Supply a remote token through `MCP_LAB_BEARER` or a JSON header object through `MCP_LAB_HEADERS`. Use CI secrets. `--protocol` accepts `auto`, `legacy` or `modern`.
- Each file holds 1–200 sequential requests. `timeout` is in milliseconds (1,000–300,000, default 30,000). Optional fields include `progress` and `notification`.
- Expected kinds are `success` (default), `tool_error`, `rpc_error` and `input_required`. Exported timeouts, cancellations and transport errors require a successful rerun by default. Review expectations before committing a suite.
- Exit code **0** means all passed, **1** means a failed assertion or request, and **2** means configuration or setup failed. The runner logs names, status, durations and failing paths. It does not print request or response bodies.

## Local data and limits

The dashboard listens on IPv4 loopback only. One Node process shares one active connection across tabs. Use separate ports for independent sessions. **Do not publish or tunnel the dashboard.** Local processes can access the API. See [Security](https://github.com/cute-baobao/mcp-test-lab/blob/main/SECURITY.md).

- Request history stays in the current tab (up to 50 entries with an approximate size budget). Reloading clears it. Recent notifications and OAuth events are held in Node memory. Disconnecting or reconnecting resets the workspace.
- Direct credentials stay in memory. Only saved HTTPS OAuth grants use the system keychain. Daily schedules and up to 30 check results use `~/.mcp-test-lab/.state/` with npx or `.state/` in the source checkout. Language and theme are browser preferences.
- Requests to the local API are limited to 1 MiB. Non-streaming HTTP responses are limited to 10 MiB. Discovery stops on repeated cursors or after 100 pages per category. Use JSON-RPC to inspect individual pages.
- This is a manual client and case runner. It does not run a model, automatically fulfill sampling or elicitation, or claim conformance with every optional extension. Cancelling a request cannot undo completed work.

## Troubleshooting

| Symptom                             | What to check                                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| HTTP 401 / 403                      | Token, scopes and issuer. Refresh or reauthorize, then decide whether to resend.                                         |
| HTTP 404 / 405 or discovery timeout | Verify the complete path, transport and protocol mode. Try Legacy for older servers.                                     |
| Missing tools                       | Inspect capabilities, catalog warnings, pagination and permissions. Send `tools/list` manually to see the raw result.    |
| stdio profile missing               | Check the file location, restart the lab and verify that the executable is on PATH. stdout must carry MCP messages only. |
| Port in use                         | Use `--port 47833` and register its new OAuth callback. Keychain entries are scoped to the port.                         |

## Development

[CI and npm releases](https://github.com/cute-baobao/mcp-test-lab/blob/main/CONTRIBUTING.md) covers dependency audits, cross-platform installation checks and automatic publication from `main`.

The CLI, server, dashboard and tests are written in TypeScript. Run `npm run typecheck` to check types. With nvm, run `nvm install` in the checkout. macOS users can also double-click [start.command](https://github.com/cute-baobao/mcp-test-lab/blob/main/scripts/macos/start.command).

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

The checks cover formatting, TypeScript type checking, Node tests and the production build. Browser tests exercise both languages, demo requests, errors, cancellation, history, OAuth and stdio. See [contributing](https://github.com/cute-baobao/mcp-test-lab/blob/main/CONTRIBUTING.md) for the project structure and [open an issue](https://github.com/cute-baobao/mcp-test-lab/issues/new/choose) for a reproducible problem or feature request.

Released under the [MIT License](https://github.com/cute-baobao/mcp-test-lab/blob/main/LICENSE). The build includes third-party notices in `dist/third-party-licenses.txt`.
