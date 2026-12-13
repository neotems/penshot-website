# PenShot 官网

PenShot（`story-shot-agent`）的官方文档与产品站，基于 Docusaurus 构建。

把任意长度的剧本拆成 5 秒级、视觉连贯的 AI 视频分镜提示词包，附带资产计划与模型路由，输出可直接投喂 Sora、Veo、Runway、可灵。

## 内容范围

- 首页：产品定位、八阶段流水线、能力矩阵、集成入口与文档导航
- 文档：17 篇中文文档 + 英文翻译，覆盖概览、快速开始、架构、节点、一致性、资产交接、模型路由、接入与记忆等
- 多语言：默认简体中文，可切换 English
- 多版本：`v1.x`（最新）+ `v0.x`（0.4.9 快照），并提供 `/docs/latest/` 别名指向最新版本
- 多主题：亮色 / 暗色 / 跟随系统
- 本地全文检索、Mermaid 图示、代码高亮

## 环境要求

- Node.js 18+
- npm

## 本地开发

```bash
npm install
npm start
```

默认语言为简体中文，可在导航栏切换语言、版本与主题。

## 构建

```bash
npm run build
```

构建产物输出到 `build/`，包含 `zh-Hans` 与 `en` 两套静态站点。

## 维护说明

- 文档源文件位于 `docs/`（下一版本的工作副本）；发布新版本时执行 `npm run docusaurus docs:version <version>` 生成对应快照，并在 `docusaurus.config.ts` 的 `versions` 中登记 `label` 与 `path`。
- 版本路径：`/docs/v1.0/`、`/docs/v0.4.9/` 分别对应 v1.x、v0.x；`/docs/latest/` 由 `@docusaurus/plugin-client-redirects` 重定向到 `versions.json` 中的最新版本，升级时无需更换收藏与外部链接。
- 文档总览页为 `docs/index.md`（`slug: /`），导航「文档」指向最新版本的文档根路径，「快速开始」指向最新版本的快速开始页。
- 英文翻译位于 `i18n/en/docusaurus-plugin-content-docs/`。
- 文档使用 `markdown.format: 'md'`（CommonMark）以保留原始 HTML 表格与段落；Mermaid 图示以 `<pre class="mermaid">` 原始 HTML 内嵌，由 `src/clientModules/mermaidInit.js` 在客户端渲染。
- 首页与全局视觉样式位于 `src/css/custom.css` 与 `src/css/homepage.css`。

## 部署

GitHub Pages：在仓库设置中将 **Pages → Build and deployment → Source** 设为 **GitHub Actions**。

- 自定义域名（`https://shot.helpenx.com`）：`url: 'https://shot.helpenx.com'`，`baseUrl: '/'`。
- 项目页（`https://ORG.github.io/REPO/`）：`url: 'https://ORG.github.io'`，`baseUrl: '/REPO/'`。

## 链接

- 源码：https://github.com/neopen/story-shot-agent
- PyPI：https://pypi.org/project/penshot/
- Docker Hub：https://hub.docker.com/r/neotems/penshot

## License

- 本官网内容（文案、文档、视觉资源）采用 [CC BY 4.0](LICENSE) 许可。
- PenShot 组件本体（`story-shot-agent`）采用 Apache-2.0 许可，详见组件仓库。
