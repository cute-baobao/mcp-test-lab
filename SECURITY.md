# Security · 安全说明

## Report privately

If you suspect a vulnerability, check the [Security tab](https://github.com/cute-baobao/mcp-test-lab/security) for a private reporting option. If unavailable, [contact the maintainer](https://github.com/cute-baobao) through a published private channel or open an issue that only asks for a private contact. Keep reproduction details, access credentials and sensitive data out of public issues.

Include the affected commit or version, platform, transport, impact and a minimal example with synthetic data. The current `main` branch receives fixes.

## Trust boundaries

- Use a trusted, single-user machine. The app binds to IPv4 loopback. It checks Host, browser origin and a custom request header. A local process can imitate those headers. Do not expose the port through a tunnel, reverse proxy or public network.
- Review the destination before connecting. HTTP can reach local services. Only run trusted stdio commands. Processes can access files and services as your user. Review the config, command, arguments, working directory and environment before launching.
- A server's labels, read-only hints, instructions and returned content are untrusted. Use least-privilege test credentials and a disposable environment. A timeout or cancellation does not roll back side effects.
- Treat responses, notifications, exported requests, terminal history and screenshots as potentially sensitive. Credential masking only covers recognized values. A tool can return private data in arbitrary formats.
- For suspected credential disclosure, revoke the affected grant at the provider. Removing a saved grant locally does not revoke it remotely.

## 私下报告

发现安全问题时，请先查看 [Security 页面](https://github.com/cute-baobao/mcp-test-lab/security) 是否提供私密报告入口。若不可用，请通过[维护者主页](https://github.com/cute-baobao)公布的私密渠道联系，或只发一条询问私密联系方式的 Issue。请勿在公开 Issue 中贴出漏洞细节、凭证或敏感数据。

请附受影响的提交或版本、平台、传输方式、影响范围和使用模拟数据的最小复现。安全修复面向当前 `main` 分支。

## 信任边界

- 仅在可信的单用户电脑使用。服务监听 IPv4 回环地址，校验 Host、浏览器来源和专用请求头。本地程序仍能模拟这些请求头，请勿通过隧道、反向代理或公网暴露端口。
- 连接前核对目标地址。HTTP 可以访问本机服务。stdio 子进程拥有当前用户权限，只运行已核实的配置、命令、参数、工作目录和环境变量。
- 服务端的标签、只读提示、说明及结果都需要自行判断。请用最小权限的测试账号和可丢弃的测试环境。超时或取消无法撤销已发生的操作。
- 响应、通知、导出的请求、终端历史和截图都可能包含敏感信息。脱敏只覆盖能识别的凭证值，工具可能以任意格式返回私人数据。
- 怀疑凭证泄露时，请在授权方撤销凭证。删除本地保存的授权不会撤销远程授权。
