# MCP Test Lab website

[English](https://cute-baobao.github.io/mcp-test-lab/) · [简体中文](https://cute-baobao.github.io/mcp-test-lab/zh/) · [Application source](https://github.com/cute-baobao/mcp-test-lab/tree/main)

The `gh-pages` branch is independent of the npm release workflow on `main`. GitHub Pages publishes `/docs` directly.

Run `node build.mjs` after editing the page template in `build.mjs` or the bilingual tutorials in `guides.mjs`. Commit the updated HTML and sitemap together with the source. Styles, scripts, SVGs and product screenshots live in `docs/`. The production origin and project path are defined in `build.mjs`. No npm packages or build service are needed.

修改双语内容后执行 `node build.mjs`，检查 `docs/` 下生成的页面和站点地图，将源码与生成文件一起提交到 `gh-pages`。网站只提供静态文档，调试客户端运行在用户本机。
