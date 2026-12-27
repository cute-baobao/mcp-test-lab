# OAuth diagnostics · 授权调试

[English README](../README.md) · [中文说明](../README.zh-CN.md) · [Security](../SECURITY.md)

## English

### Verify a refresh without external accounts

1. Start the app and select **Try the OAuth flow**. The local peer registers a public client, checks PKCE S256 and issues a 45-second access token. The demo authorization and data disappear when Node exits.
2. On **OAuth**, select **Verify access**. Note the access and refresh fingerprints. They are the first 12 hexadecimal characters of a SHA-256 digest.
3. Select **On probe 401**, set the interval to 5 seconds and apply. Leave Node running until expiry. Expect a 401 in the activity log, a refresh, two changed fingerprints and a successful read-only probe. Switch back to **Manual** when finished.
4. Try **Refresh now** and **Check now**. For a non-rotating provider, a valid refresh may keep the previous refresh token. Normal refresh accepts this. A changed scope is reported as an error.

### Policies

| Mode          | Behavior                                                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Manual        | No scheduled work. A failed interactive tool call is never automatically resubmitted.                                             |
| Before expiry | Refresh 1–3,600 seconds before expiration. Requires a known expiry and a lead time shorter than the token lifetime.               |
| On probe 401  | Probe every 5–3,600 seconds. On a 401, refresh and retry the read-only probe once.                                                |
| Daily check   | Refresh, then verify access. The initial time is 09:00 on the host clock. If the first scheduled time has passed, start tomorrow. |

A probe opens its own MCP connection. It reads the first page of `tools/list` if advertised or uses the appropriate discovery or ping request. It never invokes a business tool. Automatic before-expiry and 401 checks pause on failure. A failed daily check waits for the next day. Missed days are not replayed. A manual daily check counts for the current day.

Strict rotation tests assume single-use refresh tokens. Reuse and concurrency tests expect a rejected request with `400 invalid_grant`, then verify the next refresh. The chain test runs 3 or 10 rounds. **Use only an isolated test account.** Some providers revoke a grant after reuse. These expectations are provider-specific.

### Storage and cleanup

- Closing the web page leaves Node and any scheduled work running. Switch to Manual, disconnect or stop Node to stop the current checks.
- Saving a grant is optional. An HTTPS OAuth grant can be stored in the OS keychain, under **MCP Test Lab**, with one entry per port. The system keychain must be available and unlocked. A saved daily schedule resumes at startup. Other saved grants require **Restore from keychain**.
- Disconnect keeps the saved grant unless deletion is selected. The schedule file `~/.mcp-test-lab/.state/<port>.json` (`.state/<port>.json` in a source checkout) contains a hashed owner identifier, schedule and recent check results. Remove that file with Node stopped if you want to erase local check history. Revoke access separately at the provider.
- The application name and keychain namespace changed in version 2. Old credentials and macOS login items are not migrated or deleted. Disable any previous login item before using the same port. Authorize again in the new app.
- On macOS, [start-daily.command](../scripts/macos/start-daily.command) opens port 47832. Enabling the daily policy is a separate step. [toggle-login.command](../scripts/macos/toggle-login.command) can install or remove a login item for that port after confirmation. The computer must be awake and logged in for a check to run.

See the [MCP authorization specification](https://modelcontextprotocol.io/specification/latest/basic/authorization) for the protocol. This app supports public clients with PKCE and issuer checks. It does not implement every optional OAuth flow.

## 中文

### 不用外部账号验证刷新

1. 打开调试台，选择**体验 OAuth 授权流程**。本机示例服务动态注册公共客户端，核对 PKCE S256 后签发 45 秒有效的访问令牌。Node 退出时示例授权和数据消失。
2. 进入 **OAuth**，点击**验证访问**。记下两枚令牌的指纹。指纹是 SHA-256 摘要的前 12 个十六进制字符。
3. 选择**探测遇 401 刷新**，将间隔设为 5 秒并应用。保持 Node 运行直到过期，观察日志中的 401、刷新、两个指纹变化和只读探测成功。完成后切回**手动**。
4. 尝试**立即刷新**和**立即巡检**。有的服务会复用原刷新令牌，常规刷新接受这种行为。如果授权范围发生变化，面板会报告错误。

### 刷新策略

| 模式            | 行为                                                                     |
| --------------- | ------------------------------------------------------------------------ |
| 手动            | 不定时运行。工作台的工具调用失败后不会自动重发。                         |
| 到期前刷新      | 提前 1–3,600 秒刷新。要求服务端返回有效期，且提前量小于令牌有效期。      |
| 探测遇 401 刷新 | 每 5–3,600 秒探测一次，收到 401 后刷新并重试一次只读探测。               |
| 每日巡检        | 先刷新再验证，默认使用本机时间 09:00。首次设置时若已经过点，从明天开始。 |

探测使用独立的 MCP 连接。有工具能力时只读 `tools/list` 第一页，否则按协议使用服务发现或 ping，不会运行实际业务工具。到期前刷新和 401 策略失败时暂停。每日巡检失败后等到下一天，不补跑过去多天的任务。手动巡检计入当天。

严格轮换测试假设刷新令牌只能使用一次。重用和并发测试期望有一次返回 `400 invalid_grant`，随后还会验证下一次刷新。连续轮换可选 3 或 10 轮。**只使用独立测试账号。** 部分服务在重用令牌后会撤销整个授权，轮换判据取决于服务端策略。

### 保存、恢复与清理

- 关闭网页后，Node 及已启用的定时任务会继续运行。切回手动、断开或停止 Node 可以停下当次运行的检查。
- 可选保存 HTTPS OAuth 授权。系统钥匙串条目使用 **MCP Test Lab** 名称，每个端口一条。需要可用且已解锁的系统钥匙串。已保存的每日计划随启动恢复，其他已保存授权需点击**从系统钥匙串恢复**。
- 默认断开时保留已保存授权，勾选删除才会清除。npx 的计划文件 `~/.mcp-test-lab/.state/<端口>.json`（从源码启动时为 `.state/<端口>.json`） 保存归属指纹、计划和近期巡检结果。如果需要清除本地记录，请在 Node 停止后删除对应文件。远程授权需另行在服务提供方撤销。
- 版本 2 更换了应用名称和钥匙串命名空间。旧凭证和 macOS 登录项不会自动迁移或删除。如需复用端口，请先停用旧登录项并在新版中重新授权。
- macOS 可双击[start-daily.command](../scripts/macos/start-daily.command) 打开 47832 端口，仍需单独开启每日巡检策略。[toggle-login.command](../scripts/macos/toggle-login.command) 经确认后可安装或移除此端口的登录项。巡检执行时电脑必须已登录并保持唤醒。

授权协议可参考 [MCP 官方文档](https://modelcontextprotocol.io/specification/latest/basic/authorization)。当前实现面向使用 PKCE 的公共客户端，核对签发方，不覆盖所有可选 OAuth 流程。
