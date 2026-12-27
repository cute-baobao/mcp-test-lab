import { mkdirSync, writeFileSync } from "node:fs";
import guides, { calculate } from "./guides.mjs";
const base = "https://cute-baobao.github.io/mcp-test-lab/",
  repo = "https://github.com/cute-baobao/mcp-test-lab",
  npm = "https://www.npmjs.com/package/mcp-test-lab";
const links = [];
const icon = (d) =>
  `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const arrow = icon("M4 12h16m-7-7 7 7-7 7"),
  external = icon("M6 18 18 6M7 6h11v11"),
  copy = icon("M8 8h13v13H8z M4 16H3V3h13v1");
const globe = icon(
  "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h20M12 2Q3 12 12 22Q21 12 12 2",
);
const gh = `<svg aria-hidden="true" width="19" height="19" fill="currentColor" viewBox="0 0 24 24"><path d="M12 .5A12 12 0 0 0 8.2 23.9c.6.1.82-.26.82-.58v-2.24c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.34-1.76-1.34-1.76-1.1-.74.08-.73.08-.73 1.2.08 1.84 1.23 1.84 1.23 1.07 1.83 2.81 1.3 3.5 1 .11-.77.42-1.3.76-1.6-2.66-.3-5.46-1.33-5.46-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1-.33 3.3 1.22a11.5 11.5 0 0 1 6 0c2.28-1.55 3.3-1.22 3.3-1.22.65 1.66.24 2.88.11 3.18.78.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.63-5.47 5.93.43.37.82 1.1.82 2.22v3.3c0 .32.22.69.83.58A12 12 0 0 0 12 .5Z"/></svg>`;
for (const zh of [false, true]) {
  const t = (a, b) => (zh ? b : a),
    lang = t("en", "zh-CN"),
    home = base + t("", "zh/"),
    docs = repo + t("#readme", "/blob/main/README.zh-CN.md"),
    shot = t("workspace.png", "workspace-zh.png");
  const command = (text) =>
    `<div class="command"><pre><code>${text.replace(/--[\w-]+/g, "<span>$&</span>")}</code></pre><button type="button" aria-label="${t("Copy command", "复制命令")}" title="${t("Copy", "复制")}">${copy}</button></div>`;
  const list = guides(t, command);
  const start = t("CLI guide", "命令行指南"),
    guide = t("Guides", "教程"),
    doc = t("Docs", "文档");
  const directory = (skip) =>
    `<section id="guides"><span class="eyebrow">${t("FIELD NOTES", "实验手册")}</span><h2>${t("MCP testing guides", "MCP 测试指南")}</h2><div class="rows">${list
      .filter((g) => g.slug !== skip)
      .map(
        (g, i) =>
          `<a href="${home + g.slug}/"><b>0${i + 1}</b><span><strong>${g.title}</strong>${g.desc}</span>${arrow}</a>`,
      )
      .join("")}</div></section>`;
  const title = t(
    "MCP Test Lab – MCP CLI, Server Inspector and Regression Tests",
    "MCP Test Lab – MCP 命令行测试工具、图形调试台与回归测试",
  );
  const desc = t(
    "Test MCP servers from the CLI or a local browser. Inspect schemas, call tools and run JSON regression tests for coding agents and CI over stdio, HTTP and SSE.",
    "用 npx 启动开源 MCP 测试工具，在命令行检查工具 Schema、调用工具并运行 JSON 回归测试。支持 AI 编程助手和 CI，可通过 stdio、Streamable HTTP 或 SSE 连接，也可以在本地图形调试台排查 OAuth 和 JSON-RPC 问题。",
  );
  const main = `<section class="hero"><div><span class="eyebrow"><i></i>v2.1.0 · ${t("Open source · MIT", "开源项目 · MIT")}</span>
 <h1>${t("Test MCP servers<br>from the <em>CLI.</em>", "在命令行里<br>测试 <em>MCP 服务</em>")}</h1>
 <p>${t("Discover tools, validate arguments and run regression tests. Get JSON your coding agent or CI can read. Try the local demo without an API key.", "查看工具列表，校验参数，运行回归测试。AI 编程助手和 CI 可直接读取 JSON 结果。试用本地示例无需 API 密钥。")}</p>
 <div class="actions">${command("npx mcp-test-lab inspect --demo --json")}<a class="cta" href="${home}cli/">${start} ${arrow}</a></div>
 <small>${t("Requires", "需要")} <a href="https://nodejs.org/">Node.js 22.12+</a> ${t("and npm", "和 npm")} · <a href="#workspace">${t("Use the browser inspector", "使用图形调试台")}</a></small></div>
 <img width="560" height="456" alt="" src="${base}flask.svg"></section>
 <section class="terminal"><span class="eyebrow">${t("Demo · Tool call", "本地示例 · 工具调用")}</span>
 <h2>${t("What does 24 + 18 return?", "24 加 18 会返回什么？")}</h2>
 ${command(calculate)}
 <div class="result"><span>${t("Sample output", "输出示例")}</span><code>result.structuredContent.value</code><strong>42</strong><span>✓ ${t("Exit 0", "退出码 0")}</span></div></section>
 <section id="workspace" class="demo dashboard"><div><span class="eyebrow">${t("Browser inspector", "图形调试台")}</span><h2>${t("See the full request.", "在浏览器里查看请求原文")}</h2><p>${t("Run the same calculation in the local dashboard. Inspect the JSON-RPC response and export a test case for CI.", "不加参数即可启动本地调试台。运行同一笔计算，查看 JSON-RPC 响应，导出用例交给 CI。")}</p></div><div>${command("npx mcp-test-lab")}<a href="${home}quick-start/">${t("Browser walkthrough", "图形调试教程")} ${arrow}</a></div></section>
 <section class="preview"><div class="bar"><span class="lights" aria-hidden="true"></span><span>127.0.0.1:47831</span><a href="${base + shot}" aria-label="${t("Open full screenshot", "查看完整截图")}">${icon("M4 10V4H10M14 4H20V10M20 14V20H14M10 20H4V14")}</a></div>
 <a href="${base + shot}"><img width="1440" height="900" src="${base + shot}" alt="${t("MCP Test Lab workspace showing a tools/call request to calculate and a structured result of 42", "MCP Test Lab 调试界面，调用 calculate 工具得到结构化结果 42")}"></a></section>
 <section class="demo"><div><span class="eyebrow">${t("CLI · regression tests", "命令行 · 回归测试")}</span><h2>${t("Run six tests in one command.", "一条命令，跑完六项测试。")}</h2><p>${t("Check tool discovery, a calculation, two error paths, a resource and a prompt against the local demo server.", "用内置服务验证工具列表、计算结果、两种错误、资源读取和提示词获取。")}</p></div><div>${command("npx mcp-test-lab cases --demo --json")}<a href="${repo}/blob/main/examples/smoke.json">${t("See the test cases", "查看示例用例")} ${external}</a></div></section>${directory()}`;
  for (const g of [null, ...list]) {
    const suffix = g ? g.slug + "/" : "",
      url = home + suffix,
      name = g ? g.title + " | MCP Test Lab" : title,
      summary = g ? g.desc : desc,
      other = base + t("zh/", "") + suffix,
      loc = t("en_US", "zh_CN");
    const ld = {
      "@context": "https://schema.org",
      "@type": g ? "TechArticle" : "SoftwareApplication",
      name: g ? g.title : "MCP Test Lab",
      url,
      description: summary,
      inLanguage: lang,
      image: base + shot,
      ...(g
        ? {
            headline: g.title,
            author: {
              "@type": "Person",
              name: "cute-baobao",
              url: "https://github.com/cute-baobao",
            },
          }
        : {
            applicationCategory: "DeveloperApplication",
            softwareVersion: "2.1.0",
            operatingSystem: "Windows, macOS, Linux",
            downloadUrl: npm,
            license: repo + "/blob/main/LICENSE",
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            sameAs: [repo, npm],
          }),
    };
    const html = `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${!g && !zh ? '<meta name="google-site-verification" content="dzQ_s_sBQGpL_rZY6EbDhhGk3fJ0vlkSkGpwPT8GQJI">' : ""}
<meta name="referrer" content="strict-origin"><script src="${base}analytics.js" defer></script>
<title>${name}</title><meta name="description" content="${summary}"><meta name="theme-color" content="#f8faf6">
<link rel="canonical" href="${url}"><link rel="alternate" hreflang="en" href="${base + suffix}"><link rel="alternate" hreflang="zh-CN" href="${base + "zh/" + suffix}"><link rel="alternate" hreflang="x-default" href="${base + suffix}">
<meta property="og:type" content="${g ? "article" : "website"}"><meta property="og:site_name" content="MCP Test Lab"><meta property="og:title" content="${name}"><meta property="og:description" content="${summary}"><meta property="og:url" content="${url}"><meta property="og:locale" content="${loc}"><meta property="og:image" content="${base + shot}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${base}lab.svg"><link rel="stylesheet" href="${base}style.css"><script src="${base}copy.js" defer></script>
<script type="application/ld+json">${JSON.stringify(ld)}</script></head><body>
<header><nav><a class="brand" href="${home}"><img width="33" height="33" src="${base}lab.svg" alt="">MCP Test Lab</a>
<a href="${home}#guides">${guide}</a><a href="${docs}">${doc} ${external}</a>
<a class="language" href="${other}" lang="${t("zh-CN", "en")}">${globe} ${t("中文", "English")}</a><a class="github" aria-label="GitHub" href="${repo}">${gh}<span>GitHub</span></a></nav></header>
<main>${g ? `<article><a class="eyebrow" href="${home}#guides">← ${guide}</a><h1>${g.title}</h1><p class="lead">${g.desc}</p>${g.body}</article>${directory(g.slug)}` : main}</main>
<footer><div><span>MCP Test Lab · <a href="${repo}/blob/main/LICENSE">MIT</a></span><a href="${docs}">${doc}</a><a href="${npm}">npm</a><a href="${repo}/issues">${t("Issues", "反馈")}</a><a href="${base}sitemap.xml">${t("Sitemap", "站点地图")}</a></div></footer>
<aside id="choices" hidden aria-labelledby="choices-label">
<strong id="choices-label">${t("Allow site analytics?", "允许网站统计吗？")}</strong>
<p>${t("Google Analytics uses cookies to measure visits, referral sources, command copies and clicks to GitHub or npm. The local inspector is never tracked. Change your choice in the footer.", "Google Analytics 使用 Cookie 统计官网访问、来源、命令复制和前往 GitHub 或 npm 的点击。本地调试台不接入统计。可在页脚更改选择。")}</p>
<a href="https://policies.google.com/technologies/partner-sites">${t("How Google uses data", "Google 如何使用数据")}</a>
<div><button id="decline">${t("Decline", "拒绝")}</button><button id="accept">${t("Allow", "允许")}</button></div>
</aside>
<button hidden id="preferences">${t("Analytics settings", "统计设置")}</button>
<span id="notice" role="status"></span></body></html>`;
    const path = "docs/" + t("", "zh/") + suffix;
    mkdirSync(path, { recursive: true });
    writeFileSync(path + "index.html", html + "\n");
    links.push(url);
  }
}
writeFileSync(
  "docs/sitemap.xml",
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    links.map((url) => `  <url><loc>${url}</loc></url>`).join("\n") +
    "\n</urlset>\n",
);
