export const calculate = `npx mcp-test-lab call calculate --demo --args '{"a":24,"operation":"add","b":18}' --timeout 5000 --json`;

export default function guides(t, command) {
  const ui = command("npx mcp-test-lab"),
    demo = command("npx mcp-test-lab cases --demo"),
    cli = command("npx mcp-test-lab cases mcp-cases.json --stdio lab-stdio");
  const test = `<pre><code>[
  {
    "name": "24 + 18",
    "method": "tools/call",
    "params": {
      "name": "calculate",
      "arguments": {
        "a": 24, "operation": "add", "b": 18
      }
    },
    "expect": {
      "kind": "success",
      "equals": { "/result/structuredContent/value": 42 }
    }
  }
]</code></pre>`;
  const action = `<pre><code>name: MCP regression
on: [push, pull_request]
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npx --yes mcp-test-lab@2.1.0 cases mcp-cases.json --stdio lab-stdio --json</code></pre>`;
  return [
    {
      slug: "cli",
      title: t("Test MCP tools from the command line", "用命令行测试 MCP 工具"),
      desc: t(
        "Discover schemas, call a tool and check JSON results in a script or coding agent. The demo runs locally without a browser or API key.",
        "从发现 Schema 到调用工具，在脚本或 AI 编程助手里检查 JSON 结果。本地示例无需浏览器和 API 密钥。",
      ),
      body:
        t(
          "<h2>Discover tools first</h2><p>Use Node.js 22.12+ and npm. If you have an older install, use <code>npx mcp-test-lab@latest</code> for these commands. Each demo starts a temporary local server. Inspect the handshake, protocol and capabilities, then find <code>calculate</code> and its <code>inputSchema</code>. Both commands follow pagination without calling any tools.</p>",
          "<h2>先看服务提供了哪些工具</h2><p>准备好 Node.js 22.12+ 和 npm。如果本机装过旧版，请把下面的命令前缀换成 <code>npx mcp-test-lab@latest</code>。每条示例命令都会启动临时本地服务。先检查握手、协议和服务能力，再找到 <code>calculate</code> 的 <code>inputSchema</code>。两条命令都会自动翻页，不会调用工具。</p>",
        ) +
        command("npx mcp-test-lab inspect --demo --json") +
        command("npx mcp-test-lab list tools --demo --json") +
        t(
          "<h2>Check 24 + 18</h2><p><code>call</code> validates the JSON arguments against the tool schema before sending a request. Use <code>--args -</code> for JSON on stdin. The timeout applies to each operation in milliseconds, from 1,000 to 300,000. A timeout cannot undo an action.</p>",
          "<h2>验证 24 加 18 的结果</h2><p><code>call</code> 在发送请求前按工具 Schema 校验 JSON 参数。用 <code>--args -</code> 可从标准输入读取 JSON。<code>--timeout</code> 设置每次操作的超时，范围为 1,000 至 300,000 毫秒。超时无法撤销已经执行的操作。</p>",
        ) +
        command(calculate) +
        t(
          "<p>Expect <code>result.structuredContent.value</code> to equal <strong>42</strong>. With <code>--json</code>, stdout contains one JSON document even on failure. Optional <code>--progress</code> sends progress to stderr.</p><h2>Tell failures apart</h2><p>Try a deliberate JSON-RPC failure. HTTP returns 200, but the CLI reports <code>rpc_error</code> and exits 1. A tool returning <code>isError</code> instead produces <code>tool_error</code>.</p>",
          "<p>检查 <code>result.structuredContent.value</code> 是否为 <strong>42</strong>。使用 <code>--json</code> 后，即使失败，标准输出也只包含一个 JSON 文档。加上 <code>--progress</code>，进度会写入标准错误流。</p><h2>区分不同的失败</h2><p>下面的示例故意触发 JSON-RPC 错误。虽然 HTTP 返回 200，CLI 仍会报告 <code>rpc_error</code> 并以 1 退出。工具返回 <code>isError</code> 时则会报告 <code>tool_error</code>。</p>",
        ) +
        command(
          `npx mcp-test-lab call fail --demo --args '{"kind":"rpc"}' --json`,
        ) +
        t(
          '<p>Exit 0 means success. Exit 1 signals an operation or assertion failure. Exit 2 signals invalid input, a schema mismatch or a setup failure. Run all six demo cases below, then <a href="../regression-testing/">add your own assertions to CI</a>.</p>',
          '<p>退出码 0 表示成功，1 表示执行或断言失败，2 表示输入、Schema 校验或连接准备失败。运行下面六条示例用例，再<a href="../regression-testing/">把自己的断言加入 CI</a>。</p>',
        ) +
        command("npx mcp-test-lab cases --demo --json") +
        t(
          "<h2>Connect your server</h2><p>Try the bundled stdio profile, or replace the sample HTTP URL with your endpoint. Add <code>--sse</code> for legacy SSE. Review stdio profiles before use because even discovery starts the configured process.</p>",
          "<h2>连接自己的服务</h2><p>可以试用内置的 stdio 配置，或把示例 HTTP 地址改为自己的端点。旧版 SSE 加上 <code>--sse</code>。使用 stdio 前先检查启动命令，仅查询工具列表也会启动该进程。</p>",
        ) +
        command("npx mcp-test-lab list tools --stdio lab-stdio --json") +
        command(
          "npx mcp-test-lab inspect --url http://127.0.0.1:3000/mcp --json",
        ) +
        t(
          '<p>Set <code>MCP_LAB_BEARER</code> or <code>MCP_LAB_HEADERS</code> (a JSON object) through your secret manager. On <code>auth_error</code> the CLI never opens OAuth or retries the call. Keep sensitive results out of logs. Review side effects before replaying cases or using the <a href="https://github.com/cute-baobao/mcp-test-lab/blob/main/.agents/skills/mcp-test-lab/SKILL.md">coding agent skill</a>.</p>',
          '<p>通过密钥管理器设置 <code>MCP_LAB_BEARER</code> 或 <code>MCP_LAB_HEADERS</code>（JSON 对象）。出现 <code>auth_error</code> 时，CLI 不会自动打开 OAuth 页面或重试调用。避免把敏感结果写入日志。重放用例或使用 <a href="https://github.com/cute-baobao/mcp-test-lab/blob/main/.agents/skills/mcp-test-lab/SKILL.md">AI 编程助手技能</a>前，先检查操作的副作用。</p>',
        ),
    },
    {
      slug: "quick-start",
      title: t(
        "Test an MCP server in the browser",
        "用浏览器调试本地 MCP 服务",
      ),
      desc: t(
        "Make your first tool call and learn why HTTP 200 can still mean a failed operation.",
        "从第一次调用工具开始，弄清楚为什么 HTTP 200 也可能意味着工具执行失败。",
      ),
      body: t(
        `<h2>Start the inspector</h2><p>Install <a href="https://nodejs.org/">Node.js 22.12 or newer</a> with npm. In a terminal, run the command below. Check the package name if npx asks for installation approval.</p>${ui}
<p>Open the address printed by the command, usually <code>http://127.0.0.1:47831</code>. Keep the dashboard local. The public website only serves documentation.</p>
<h2>Send a real request</h2><p>Choose <strong>Open demo → calculate → Run tool</strong>. This sends <code>tools/call</code> to an MCP server on your computer. The default inputs add 24 and 18. Look for 42 in the structured response, then open <strong>Request</strong> to see the arguments and ID.</p>
<h2>Reproduce two failures</h2><p>Change the operation to <code>divide</code> and set <code>b</code> to 0. Run again. The HTTP exchange can succeed even though the tool returns <code>result.isError = true</code>. This tells you the tool received a request it could not complete.</p><p>Now run <code>fail</code> with <code>kind = rpc</code>. Inspect the JSON tab for a top-level <code>error</code> with code <code>-32602</code>. When writing tests, expect <code>tool_error</code> for the first case and <code>rpc_error</code> for the second.</p><p>Stop the server with Ctrl+C in the terminal.</p>`,
        `<h2>启动调试客户端</h2><p>安装 <a href="https://nodejs.org/">Node.js 22.12 或更新版本</a>和 npm。在终端运行下面的命令。如果 npx 首次提示安装，请核对包名后确认。</p>${ui}
<p>打开终端显示的地址，通常是 <code>http://127.0.0.1:47831</code>。官网只提供文档，调试台在你的电脑上运行。请勿将调试台暴露到公网。</p>
<h2>发送第一次请求</h2><p>选择<strong>打开示例 → calculate → 运行工具</strong>。客户端会向本机的 MCP 服务发送真实的 <code>tools/call</code> 请求。默认参数是 24 加 18。先看结构化结果是否为 42，再切换到<strong>请求</strong>查看参数和请求 ID。</p>
<h2>复现两种不同的失败</h2><p>将操作改为 <code>divide</code>，把 <code>b</code> 改成 0，再次运行。即使 HTTP 返回 200，工具仍可能返回 <code>result.isError = true</code>。这说明工具收到了请求，但无法完成除零运算。</p><p>再调用 <code>fail</code>，设置 <code>kind = rpc</code>。打开 JSON，可以看到顶层 <code>error</code> 对象，错误码是 <code>-32602</code>。写测试时，第一种错误应断言 <code>tool_error</code>，第二种应断言 <code>rpc_error</code>。</p><p>测试结束后在终端按 Ctrl+C 停止服务。</p>`,
      ),
    },
    {
      slug: "transports",
      title: t(
        "Connect over stdio, Streamable HTTP or SSE",
        "通过 stdio、Streamable HTTP 或 SSE 连接服务",
      ),
      desc: t(
        "Choose a transport, check the handshake and verify the tools your MCP server exposes.",
        "根据服务的启动方式选择传输协议，检查握手结果，确认服务暴露了哪些工具。",
      ),
      body:
        ui +
        t(
          `<h2>If you have a URL</h2><p>Select <strong>Streamable HTTP</strong> for a modern HTTP endpoint. For a server listening at <code>http://127.0.0.1:3000/mcp</code>, enter that full URL. Use <strong>SSE</strong> for a legacy HTTP+SSE server. Check the actual path in your server configuration. Use HTTPS for remote connections.</p><p>Select the required authentication. For a bearer token, paste only its value in the token field. Keep tokens out of URLs. Choose <strong>Connect</strong>, then inspect the server info and tool list before running a tool.</p><h2>If you have a command</h2><p>Select <strong>stdio → lab-stdio → Connect</strong> to verify the bundled example. For your own server, create a file named <code>servers.local.json</code> next to your Node server. Replace the script name with your reviewed entry point.</p>`,
          `<h2>服务提供了 URL</h2><p>现代 HTTP 端点选择 <strong>Streamable HTTP</strong>。例如服务监听在 <code>http://127.0.0.1:3000/mcp</code>，就填写这个完整地址。旧版 HTTP+SSE 服务选择 <strong>SSE</strong>。请以服务实际配置的路径为准，远程连接使用 HTTPS。</p><p>按服务要求选择认证方式。使用 Bearer Token 时，只在令牌输入框中填写令牌值，避免把密钥放进 URL。点击<strong>连接</strong>后，先检查服务信息和工具列表，再运行工具。</p><h2>服务提供了启动命令</h2><p>选择 <strong>stdio → lab-stdio → 连接</strong>验证内置示例。如果要测试自己的 Node 服务，在入口文件旁创建 <code>servers.local.json</code>，将示例中的脚本名替换为你检查过的入口文件。</p>`,
        ) +
        `<pre><code>{
  "mcpServers": {
    "local": {
      "command": "node",
      "args": ["./my-server.mjs"]
    }
  }
}</code></pre>` +
        t(
          "<p>Stop the inspector with Ctrl+C and restart it from that directory. Select the <code>local</code> profile. Commands run with your operating system permissions.</p>",
          "<p>按 Ctrl+C 停止调试台，进入该目录，运行下面的命令重新启动，再选择 <code>local</code> 配置。启动命令会使用当前系统账号的权限。</p>",
        ) +
        command("npx mcp-test-lab --config ./servers.local.json") +
        t(
          "<h2>When discovery fails</h2><p>Check the negotiated protocol and capabilities. Try Legacy if an older server rejects automatic discovery. An empty tools list can be valid for a server that only provides resources or prompts.</p>",
          "<h2>发现服务失败时怎么查</h2><p>查看协商的协议版本和服务能力。旧服务拒绝自动探测时，可以尝试旧版握手。只提供资源或提示词的服务，工具列表为空也可能是正常结果。</p>",
        ),
    },
    {
      slug: "regression-testing",
      title: t(
        "Run MCP regression tests in GitHub Actions",
        "在 GitHub Actions 中运行 MCP 回归测试",
      ),
      desc: t(
        "Export a tool call, assert the response value and rerun it on every pull request.",
        "导出工具调用，为结果字段添加断言，在每个 PR 上自动验证。",
      ),
      body: t(
        `<h2>Check the runner</h2><p>With Node.js 22.12+ and npm, run the six built-in tests. The CLI starts its own demo server.</p>${demo}
<h2>Save a case with an assertion</h2><p>In the local inspector, run the default <strong>calculate</strong> example. Choose <strong>History → Export cases</strong>. Review arguments for sensitive values and side effects before replaying or committing. Add the exact value check under <code>expect.equals</code>. For a standalone example save this as <code>mcp-cases.json</code>.</p>${test}${cli}
<p>Try changing the expected 42 to 43. The runner should report the failing path and exit with code 1. Restore 42 before committing. Code 2 indicates a setup error.</p><h2>Run the same file on a pull request</h2><p>Commit the JSON file at the repository root and this workflow at <code>.github/workflows/mcp.yml</code>. It uses the bundled stdio server.</p>${action}
<p>To test your own HTTP service, start it on the runner first. Replace <code>--stdio lab-stdio</code> with <code>--url http://127.0.0.1:3000/mcp</code> and use cases for that service. Use disposable test data since replay makes real calls.</p>`,
        `<h2>验证命令行环境</h2><p>准备好 Node.js 22.12+ 和 npm，运行内置的六个测试。命令行会自行启动示例服务。</p>${demo}
<h2>导出用例并添加断言</h2><p>在本地调试台运行默认的 <strong>calculate</strong> 示例，选择<strong>历史 → 导出用例</strong>。重放或提交前先检查参数中的敏感信息和执行副作用。要检查具体数值，在 <code>expect.equals</code> 中补充字段断言。也可以直接把以下示例保存为 <code>mcp-cases.json</code>。</p>${test}${cli}
<p>试着将预期值 42 改为 43，测试应报告失败字段，退出码为 1。提交前改回 42。退出码 2 表示配置或启动失败。</p><h2>在 PR 中重复运行</h2><p>把 JSON 文件放在仓库根目录，将下面的配置保存到 <code>.github/workflows/mcp.yml</code>。这个示例使用内置的 stdio 服务。</p>${action}
<p>要验证自己的 HTTP 服务，先在 CI 环境中启动它，然后把 <code>--stdio lab-stdio</code> 换成 <code>--url http://127.0.0.1:3000/mcp</code>，并改用对应服务的用例。重放会真实调用工具，请使用可丢弃的测试数据。</p>`,
      ),
    },
    {
      slug: "oauth",
      title: t("Debug MCP OAuth with PKCE", "调试 MCP OAuth 授权与 PKCE"),
      desc: t(
        "Test authorization and token refresh locally, then check the issuer and callback for your own service.",
        "先在本机验证授权和令牌刷新，再核对自己服务的签发方与回调地址。",
      ),
      body:
        ui +
        t(
          `<h2>Start with the local provider</h2><p>Choose <strong>Try the OAuth flow</strong> and complete the local authorization. The access token expires in 45 seconds. Open OAuth to check access, wait for expiry, then test refresh and verify access again. A grant without a refresh token may require a new authorization.</p><h2>Connect your provider</h2><p>Select Streamable HTTP and OAuth 2.1 with PKCE. Enter the MCP URL without a query or fragment. Add scopes separated by spaces. When the authorization server is on a different origin, verify its identity and configure the trusted issuer explicitly.</p><h2>Check redirect errors</h2><p>If dynamic registration is unavailable, use a public client ID with token endpoint authentication set to <code>none</code>. Register the exact callback shown in the UI, normally <code>http://127.0.0.1:47831/callback</code>. A change of port changes this URL. Never paste a client secret.</p><p>Use a disposable grant for rotation tests. Reusing a rotated refresh token can invalidate the grant.</p>`,
          `<h2>先用本地授权服务验证</h2><p>在调试台体验 OAuth 流程，完成本机授权。示例访问令牌会在 45 秒后过期。在 OAuth 面板检查访问权限，等待令牌过期，再测试刷新并重新验证访问。如果服务没有颁发刷新令牌，可能需要重新授权。</p><h2>连接自己的授权服务</h2><p>选择 Streamable HTTP 和 OAuth 2.1 PKCE。填写不含查询参数或片段的 MCP 地址，多个权限范围用空格分隔。如果授权服务器和 MCP 服务不同源，先确认其身份，再显式配置可信签发方。</p><h2>排查回调地址不匹配</h2><p>如果服务不支持动态注册，使用公开客户端 ID，令牌端点认证方式设为 <code>none</code>。完整登记界面显示的回调地址，默认是 <code>http://127.0.0.1:47831/callback</code>。端口变化后也要更新回调地址。不要粘贴客户端密钥。</p><p>刷新令牌轮换测试可能让整次授权失效，请使用专门的测试账号。</p>`,
        ),
    },
  ];
}
