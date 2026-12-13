---
title: "项目概览"
sidebar_label: "项目概览"
description: "PenShot 1.0 的定位、核心能力、双编排模式、输出契约与社区版能力边界。"
keywords: ["PenShot","项目概览","剧本分镜","FilmPlan","LangGraph","双编排","社区版"]
sidebar_position: 1
---

PenShot（`story-shot-agent`）把短剧本转换为**可验证、可交接**的分镜计划。核心产物是 `FilmPlan`：一份版本化契约，包含场景、角色、镜头、片段、提示词、资产引用、模型路由、质量报告与连续性结果。

它解决的不是“直接生成视频”，而是视频生成之前最容易出错的一步：**把剧本拆成符合模型时长限制、且跨片段保持一致的生成单元**。

## 1.0 的关键变化

| 变化 | 说明 |
| --- | --- |
| 默认编排改为 LangGraph | 完整流程使用 12 节点状态图，负责回滚、质量循环、人工介入与检查点 |
| 新增 Native 快速路径 | 窗口规划与跨轮连续性场景使用顺序流水线，避免图编排开销 |
| 契约优先 | 所有入口最终返回同一份 `FilmPlan`，输出前执行 JSON Schema 与生产语义双重校验 |
| 全新包结构 | `core` / `engine` / `agents` / `providers` / `harness` / `adapters` / `plugins` 分层 |
| 插件 SPI | 通过清单声明能力、权限、端口与 `FilmPlan` 前后增强 |
| 任务治理外置 | 队列、并发、批次、取消与恢复交给 NeoTask，核心安装不再强依赖任务框架 |
| 社区能力收敛 | 长期记忆、RAG、长剧本跨块合并等能力迁移至专业版 |

## 它做什么

- 解析自然语言剧本、标准剧本或已有分镜文本，识别场景、角色、对白与动作。
- 规划镜头，并按 AI 视频模型的时长约束切分为不超过 5 秒的片段。
- 生成片段级正向提示词、负向提示词与音频意图。
- 生成声明式资产计划（角色、场景、道具）与模型路由结果。
- 执行规则质量门禁与角色、场景、动作、风格、时间、道具六类连续性检查。
- 将结果收敛为 `FilmPlan`，并提供 SDK、CLI、REST、MCP 四种接入方式。

## 它不做什么

| 边界 | 说明 |
| --- | --- |
| 不内置视频生成 | 片段提示词交给下游视频模型执行；社区版不调用视频生成 API |
| 默认不调用图像生成 | 资产以声明式提示词输出；只有显式启用文生图配置时才生成静态资产锚点 |
| 不做配音与口型同步 | 只输出音频意图、音色与时长建议 |
| 不做成片剪辑 | 不负责拼接、转场与字幕合成 |
| 不提供长期记忆与 RAG | 社区版仅保留单次请求的短期上下文与本地词法检索 |

## 双编排模式

<div class="mermaid">flowchart LR
    A[调用入口] --&gt; B{pipeline}
    B --&gt;|auto 且无窗口/跨轮上下文| C[LangGraph 工作流]
    B --&gt;|auto 且有 scene_range / continuity_context| D[Native 快速路径]
    B --&gt;|langgraph| C
    B --&gt;|native| D
    C --&gt; E[FilmPlan]
    D --&gt; E</div>

- **LangGraph**：默认完整编排，节点级重试、质量修复回路、人工暂停与检查点恢复都由状态图负责。
- **Native**：按固定阶段顺序执行，适合窗口规划（`scene_range`）与跨轮连续性（`continuity_context`）等需要低开销的场景。
- `pipeline="auto"` 时根据请求自动选择；也可以显式指定 `langgraph` 或 `native`。

## 默认规划流水线

<div class="mermaid">flowchart LR
    A[规范化剧本] --&gt; B[剧本解析]
    B --&gt; C[上下文构建]
    C --&gt; D[资产锚点]
    D --&gt; E[镜头规划]
    E --&gt; F[片段切分]
    F --&gt; G[提示词生成]
    G --&gt; H[模型路由]
    H --&gt; I[质量审查]
    I --&gt; J[连续性检查]
    J --&gt; K[FilmPlan 校验]</div>

## 社区版与专业版边界

| 能力 | 社区版（1.x） | 专业版 |
| --- | --- | --- |
| `FilmPlan` 契约与语义校验 | 支持 | 复用社区契约 |
| LangGraph / Native 双编排 | 支持 | 复用并扩展 |
| SDK / CLI / REST / MCP | 支持 | 复用 |
| 异步任务（NeoTask） | 支持，含队列、批次、取消、恢复 | 复用并扩展调度 |
| 人工审批 | 暂停 / 恢复 + REST 审批接口 | 多角色、版本校验、并发审批 |
| 插件增强 | 能力、端口与 `FilmPlan` before/after | 私有扩展包 |
| 短期上下文与本地检索 | 支持 | 扩展为分层记忆 |
| 长期记忆 / RAG | 不支持 | 支持 |
| 长剧本跨块合并 | 不支持（提供按场景窗口） | 支持 |
| 沙箱执行 | 不声明该能力 | 由部署环境提供 |

## 技术栈

- Python `>=3.10`
- LangGraph `>=1.1.4` 与 `langgraph-checkpoint-sqlite`
- Pydantic 2、JSON Schema、`referencing`
- 可选：FastAPI / Uvicorn（REST）、NeoTask（异步任务）、Redis（任务存储）、LangChain Provider（LLM）
- 许可证：Apache-2.0

## 下一步

- 想立即运行：[快速开始](./quick-start.md)
- 想理解输出字段：[共享契约](../core-design/contracts.md)
- 想接入现有系统：[集成指南](../integrations/integration.md)
- 想扩展流程：[插件开发](../integrations/plugins.md)
