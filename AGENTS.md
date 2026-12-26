# AGENTS.md

本文件面向参与本仓库维护的 AI 编程助手与开发者，说明 PenShot 官网的定位、约束、开发规范与内容边界。修改本仓库前请先阅读本文。

## 项目定位

| 项 | 值 |
| --- | --- |
| 官网 | https://shot.helpenx.com |
| 官网仓库 | https://github.com/neotems/penshot-website （`main` 分支） |
| 产品源码 | https://github.com/neopen/story-shot-agent |
| PyPI | https://pypi.org/project/penshot/ |
| Docker Hub | https://hub.docker.com/r/neotems/penshot |
| 技术博客 | https://pengline.cn |
| 联系邮箱 | neopen.dev@gmail.com |
| 产品定位 | 开源的剧本分镜智能体：把任意长度剧本拆成 5 秒级、视觉连贯的 AI 视频分镜提示词包，交付资产计划与模型路由，可对接 Sora、Veo、Runway、可灵 |
| 技术栈 | Docusaurus 3 + React 18 + TypeScript，Node.js 18+（GitHub Actions 使用 Node 20），本地全文检索、Mermaid 图表 |

## 常用命令

```bash
npm install
npm start              # 本地开发
npm run build          # 构建全部语言（zh-Hans + en），产物在 build/
npm run build:zh       # 仅中文
npm run build:en       # 仅英文
npm run serve          # 预览构建产物
```

改动文档或页面后必须执行 `npm run build` 验证，确保中英文均可构建且无新增死链。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `docs/` | 下一版本文档工作副本，必须与当前最新发布快照 `versioned_docs/version-1.0/` 保持一致 |
| `versioned_docs/version-1.0/` | `v1.x` 最新版本快照（当前最新版本） |
| `versioned_docs/version-0.4.9/` | `v0.x` 历史快照（0.4.9） |
| `i18n/en/docusaurus-plugin-content-docs/` | 英文翻译，按版本目录逐页对应 |
| `i18n/en/docusaurus-theme-classic/navbar.json` | 导航项英文翻译 |
| `versions.json` | 版本列表 `["1.0", "0.4.9"]`，第 0 项为最新版本，升级时只改这里 |
| `docusaurus.config.ts` | 站点配置；版本标签/路径由 `versions.json` 自动生成；`/docs/latest/` 与旧 `/docs/...` 路径由 `@docusaurus/plugin-client-redirects` 重定向 |
| `sidebars.ts` | 文档侧边栏 |
| `src/pages/index.tsx`、`src/pages/index.module.css` | 首页（产品定位、八阶段流水线、能力矩阵、集成入口、文档导航） |
| `src/theme/Footer/index.tsx` | 页脚（品牌、状态、资源链接、联系邮箱） |
| `src/css/custom.css`、`src/css/homepage.css` | 全局与首页视觉样式 |
| `src/clientModules/mermaidInit.js` | 客户端渲染 `<div class="mermaid">` 与全屏缩放预览 |

## 文档版本与内容规则

1. **版本路径规则（硬约束）**：保留各版本独立路径（`/docs/v1.0/` 对应 `v1.x`，`/docs/v0.4.9/` 对应 `v0.x`），同时提供 `/docs/latest/` 别名指向最新版本。版本标签与路径从 `versions.json` 推导，升级时调整 `versions.json` 并同步 `docusaurus.config.ts` 的版本登记，不要手写散落路径。
2. **发布新版本流程**：在 `docs/` 完成新版本内容后执行 `npm run docusaurus docs:version <version>` 生成对应快照，在 `docusaurus.config.ts` 的 `versions` 中登记 `label` 与 `path`，更新 `versions.json`，并同步英文翻译与首页/页脚入口。
3. **快照与翻译同步**：`docs/`、`versioned_docs/version-1.0/`、英文翻译目录必须一致更新；中文为准，英文保持同等信息量。历史快照 `version-0.4.9` 仅修复明显错误，不要混入 1.x 内容。
4. **功能描述真实**：只描述 PenShot 实际能力与边界。社区版**不内置视频生成、默认不调用图像生成、不做配音与口型同步、不做成片剪辑、不提供长期记忆与 RAG**；文档必须明确区分社区版与专业版能力边界，不夸大、不描述不存在的功能。
5. **核心概念准确**：核心产物是 `FilmPlan` 契约；默认编排为 LangGraph（12 节点状态图，负责回滚、质量循环、人工介入与检查点），`pipeline="auto"` 时窗口规划（`scene_range`）与跨轮连续性（`continuity_context`）走 Native 快速路径；输出前执行 JSON Schema 与生产语义双重校验；任务治理交给 NeoTask。
6. **官网文档风格**：清晰易懂、少废话、有依据；每个知识点尽量包含「使用场景」「注意事项与建议」；参考内容优先表格化，核心设计类页面保持精简、避免罗列内部实现清单。
7. **导航与入口**：文档总览页为 `docs/index.md`（`slug: /`）；导航「文档」指向最新版本文档根路径，「快速开始」指向最新版本的快速开始页；新增页面后同步更新 `sidebars.ts` 与首页文档入口。

## Mermaid 图表

- 本站 `markdown.format: 'md'`（CommonMark），Mermaid 主题不会转换 ```` ```mermaid ```` 代码围栏；图表必须使用原始 HTML `<div class="mermaid">...</div>` 内嵌，由 `src/clientModules/mermaidInit.js` 在客户端渲染。
- 不要把 `<div class="mermaid">` 改成 `<pre>`：主题的 `Pre` 组件会吞掉原始 `<pre>` 元素。
- `mermaidInit.js` 已显式 `import 'd3-transition'`，用于修复 webpack 摇树导致的 `tooltipElem.transition is not a function`，不要删除。

## 通用开发约束

- 所有官网联系邮箱统一使用 `neopen.dev@gmail.com`；脱敏示例邮箱（如 `alice@example.com`）无需替换。
- 手工引用 CSS / JS 静态资源时必须追加版本号（如 `?v=1`），避免浏览器缓存导致更新不生效；构建产物自带哈希的资源除外。
- 通用能力优先沉淀常量与统一配置，按标准架构与合适的设计模式实现，避免散落魔法值。
- 表格样式不要强制 `display: table; width: 100%`，否则会覆盖默认横向滚动，导致超宽表格溢出页面。
- 前端交互提示不要使用原生 `alert` / `confirm`，沿用站点现有组件与样式。
- 顶部「生态」菜单（HelpenX Hub、NeoTask SDK、Shared Contracts、Docker Hub、技术博客、更新日志、社区交流、PyPI）改动时，同步维护 `i18n/en/docusaurus-theme-classic/navbar.json`：Docusaurus 按 `item.label.<中文标签>` 精确匹配翻译，漏改会导致英文环境显示中文。
- 提交按功能分次进行，并按 `docs` / `chore` / `feat` / `fix` 等类型分别提交；完成开发后先提交 Git，再触发部署。
- 推送到 `main` 会自动触发 `.github/workflows/deploy.yml` 部署到 GitHub Pages；未确认前不要推送。

## 内容特别说明

- 文档结构：`getting-started`（概览、快速开始、端到端示例、入口选型、术语表、Docker、更新日志）、`core-design`（架构、领域模型、引擎、节点、智能体、提供者、执行治理、插件运行时、接入适配、契约、运行时、一致性、检查点、能力、开发指南、公共工具）、`advanced`（窗口规划、首帧、人工介入、模型路由、资产交接）、`integrations`（CLI、集成指南、MCP、NeoTask、插件）、`knowledge`（上下文检索）。
- 写作与维护时先核对 `story-shot-agent` 的实际行为，不把规划中的能力写成已交付特性；版本变更同步更新 `getting-started/changelog.md`、版本快照与首页版本信息。
- 首页强调「把剧本拆成符合模型时长限制、且跨片段保持一致的生成单元」，不要表述为直接生成视频成片。
