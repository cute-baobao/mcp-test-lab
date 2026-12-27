const messages: Record<string, string> = {
  "请输入 HTTPS 或本机 HTTP 地址，不能包含凭证或片段。":
    "Use HTTPS or loopback HTTP without URL credentials or fragment.",
  "输入两个数字进行运算。除数为零时将返回工具错误。":
    "Run a calculation with two numbers. Division by zero returns a tool error.",
  左操作数: "Left operand",
  右操作数: "Right operand",
  "返回消息和可选的 JSON 元数据。":
    "Return a message and optional JSON metadata.",
  "等待期间会推送进度。可以试着中途取消请求。":
    "Emit progress updates while the server waits. Try cancelling a request.",
  "主动返回工具错误或 JSON-RPC 错误。":
    "Return a deliberate tool-level error or JSON-RPC error.",
  本地示例快速入门: "Local demo quick start",
  根据姓名生成问候语: "A greeting for a name",
  "生成摘要提示词，无需调用模型。":
    "Build a summary prompt without calling a model.",
  待总结的内容: "Text to summarize",
  摘要语言: "Language for the summary",
  已有操作正在进行: "Another request is in progress.",
  自动任务已暂停: "Schedule paused",
  "钥匙串写入失败，当前凭证仍在内存中。请检查钥匙串权限后重试保存":
    "Keychain write failed. Credentials remain in memory. Check permissions and try saving again.",
  "仅可保存 HTTPS OAuth 授权": "Only HTTPS OAuth grants can be saved.",
  钥匙串: "Keychain",
  "当前会话已保存，可在同一端口恢复": "Saved. Restore on the same port.",
  请先断开当前连接: "Disconnect the current server first.",
  授权: "Authorization",
  "模拟授权成功 · 访问令牌有效期 45 秒":
    "Demo grant issued · 45-second access token",
  已获得独立授权: "Authorized",
  当前端口没有已保存的会话: "No saved grant for this port.",
  记录格式错误: "Invalid saved grant.",
  检查中: "Checking",
  中断: "Interrupted",
  未执行: "Skipped",
  通过: "Passed",
  失败: "Failed",
  恢复: "Restore",
  "已载入钥匙串会话，请验证连接":
    "Keychain grant loaded. Verify the connection.",
  断开: "Disconnect",
  当前端口的钥匙串记录已清除: "Saved grant deleted.",
  "本地连接已断开，已保存的会话仍可恢复":
    "Disconnected. Saved grants can be restored.",
  请先连接: "Connect first.",
  "提前量 1–3600 秒，探测间隔 5–3600 秒":
    "Lead time 1–3600 s, probe interval 5–3600 s.",
  "未提供刷新令牌，请重新授权": "No refresh token. Authorize again.",
  提前量必须小于令牌有效期: "Lead time must be shorter than token lifetime.",
  请选择有效的本地时间: "Enter a valid local time.",
  策略: "Policy",
  只手动刷新: "Manual refresh only",
  双令牌已更新: "Both tokens rotated",
  未完全轮换: "One or both tokens unchanged",
  "刷新后 scope 发生变化": "Scopes changed after refresh.",
  "新令牌有效期过短，请调低提前量":
    "Token lifetime too short. Reduce the lead time.",
  "令牌未全部更新，已保留最近一次签发结果":
    "Incomplete rotation. Kept the latest tokens.",
  探测: "Probe",
  "开始刷新，随后重试一次": "Refreshing, then retrying once",
  访问令牌被拒绝: "Access token rejected",
  每日巡检: "Daily check",
  "Refresh 和 MCP 均通过": "Refresh and MCP passed",
  "无法保存巡检记录，请检查本地目录权限":
    "Cannot save checks. Verify folder permissions.",
  自动任务: "Schedule",
  请确认使用独立测试授权: "Confirm use of an isolated test grant.",
  "请选择 3 或 10 轮": "Select 3 or 10 rounds.",
  连续轮换: "Rotation chain",
  "旧刷新令牌未返回预期的 400 invalid_grant":
    "Expected 400 invalid_grant for old refresh token",
  旧令牌: "Old token",
  并发刷新: "Concurrent refresh",
  仅签发一次: "Issued once",
  "未确认另一请求返回 invalid_grant":
    "No invalid_grant from the other request.",
  验证完成: "Verified",
  后续刷新和只读调用均成功: "Follow-up refresh and probe passed.",
  "请输入 HTTPS 或本机 HTTP 地址，不能包含凭证、查询参数或片段。":
    "Use HTTPS or loopback HTTP without URL credentials, query or fragment.",
  "请填写有效的 Bearer 令牌。": "Enter a valid bearer token.",
  "请求头包含无效、重复或保留字段。":
    "Invalid, duplicate or reserved HTTP header.",
  "请求头须为 JSON 对象，最多 32 项。":
    "Headers must be a JSON object (up to 32).",
  "无法访问系统钥匙串，请检查权限。":
    "System keychain unavailable. Check permissions.",
  "请求失败，请检查地址、证书与网络。":
    "Request failed. Check the URL, certificate and network.",
  "MCP 请求失败，请检查服务、地址与传输方式。":
    "MCP request failed. Check the server, URL and transport.",
  "连接已改变，请刷新页面。": "Connection changed. Refresh the page.",
  "连接已断开，请重新连接。": "Connection closed. Reconnect to continue.",
  "服务使用独立授权方，请核实并填写可信签发方地址。":
    "This server uses a separate OAuth issuer. Verify and enter its trusted issuer URL.",
  "不支持动态注册，请填写公共 Client ID。":
    "Dynamic registration unavailable. Enter a public client ID.",
  "无法获取 OAuth 元数据，请检查签发方或使用 Bearer 令牌。":
    "OAuth metadata unavailable. Check the issuer or use a bearer token.",
  "OAuth 签发方不匹配。": "OAuth issuer mismatch.",
  "授权超时。": "Authorization expired.",
  "已取消或拒绝授权。": "Authorization cancelled or denied.",
  "超时范围为 1–300 秒。": "Timeout must be between 1 and 300 seconds.",
  "请求已取消。": "Request cancelled.",
  "请求超时。": "Request timed out.",
  "连接 MCP 超时。": "MCP connection timed out.",
  "请通过重新连接来重新初始化。": "Reconnect to repeat initialization.",
  "此协议版本不支持该方法。":
    "Method unavailable in this negotiated protocol version.",
  "MCP 结果格式无效，请查看原始响应。":
    "Invalid MCP result. Inspect the response.",
  "找不到本地命令或工作目录。": "Local command or working directory not found.",
  "请求超过 1 MiB。": "Request exceeds 1 MiB.",
  "请检查令牌或重新登录。": "Check your token or sign in again.",
  "请检查授权范围与服务权限。": "Check scopes and server permissions.",
  "请检查服务地址或重新连接。": "Check the endpoint or reconnect.",
  "请检查传输方式与服务地址。": "Check the transport and endpoint.",
  "触发限流，请稍后重试。": "Rate limited. Try again later.",
};
const chinese = Object.fromEntries(
  Object.entries(messages).map(([a, b]) => [b, a]),
);
export function localize(value: string | null | undefined, zh: boolean) {
  if (!value) return "";
  const dict = zh ? chinese : messages;
  if (Object.hasOwn(dict, value)) return dict[value];
  return value
    .split(" · ")
    .map((part) => {
      if (Object.hasOwn(dict, part)) return dict[part];
      if (zh) return part;
      return part
        .replace(/^刷新 #/, "Refresh #")
        .replace(/^已验证 /, "Verified ")
        .replace(
          /^每日 (.+) 刷新并检查 MCP$/,
          "Daily refresh and MCP probe at $1",
        )
        .replace(/^到期前 (\d+) 秒刷新$/, "Refresh $1 s before expiry")
        .replace(
          /^每 (\d+) 秒只读探测，遇 401 刷新$/,
          "Probe every $1 s, refresh on 401",
        )
        .replace(
          /^(\d+) 轮通过，每轮都验证了新令牌$/,
          "$1 rounds passed, each token verified",
        )
        .replace(
          /^并发刷新成功 (\d+) 次，授权状态不确定，请重新授权$/,
          "$1 concurrent refreshes succeeded. Authorize again.",
        );
    })
    .join(" · ");
}
