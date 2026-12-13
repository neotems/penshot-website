---
title: "术语表"
sidebar_label: "术语表"
description: "PenShot 1.0 高频术语速查：产物、架构与执行三类概念的一句话解释与出处。"
keywords: ["术语表","FilmPlan","Fragment","Stage","Port","Capability","Checkpoint"]
sidebar_position: 7
---

只解释文档中反复出现的词，一句话一个概念，细节点进对应页面。

## 产物

| 术语 | 解释 | 详见 |
| --- | --- | --- |
| `FilmPlan` | 唯一交付契约，包含剧本、镜头、片段、提示词、路由、质量与连续性 | [共享契约](../core-design/contracts.md) |
| 镜头 Shot | 叙事单位，有景别、机位与时长 | [工作流节点](../core-design/nodes.md) |
| 片段 Fragment | 按模型时长上限切开的最小生成单元，一个片段对应一次视频生成 | [共享契约](../core-design/contracts.md) |
| 提示词 Prompt | 片段级的正向/负向生成指令，`target_id` 指向片段 | [智能体层](../core-design/agents.md) |
| 资产计划 AssetPlan | 角色、场景、道具的声明式锚点规格，默认不调用生图 | [资产计划与交接](../advanced/asset-handoff.md) |
| `QualityReport` | 规则质量门禁的评分、维度分与发现项 | [一致性与质量](../core-design/consistency.md) |
| 连续性 Continuity | 角色、场景、动作、风格、时间、道具六类跨片段一致性 | [一致性与质量](../core-design/consistency.md) |

## 架构

| 术语 | 解释 | 详见 |
| --- | --- | --- |
| 契约 Contract | JSON Schema 加生产语义校验，输出前强制通过 | [共享契约](../core-design/contracts.md) |
| Stage | 一个可替换的业务执行单元，如剧本解析、片段切分 | [引擎层](../core-design/engine.md) |
| 端口 Port | 可替换的依赖接口，如知识、记忆、缓存、模型适配 | [引擎层](../core-design/engine.md) |
| 能力 Capability | 可协商的功能声明，写作 `能力ID@版本` | [能力体系与协商](../core-design/capabilities.md) |
| 插件 Plugin | 通过 SPI 提供能力、端口与 `FilmPlan` 增强 | [插件开发](../integrations/plugins.md) |
| 运行时 Runtime | 负责解析端口与协商能力，优先级为显式 > 插件 > 社区默认 | [运行时装配](../core-design/runtime.md) |

## 执行

| 术语 | 解释 | 详见 |
| --- | --- | --- |
| `pipeline` | 编排选择：`langgraph`、`native` 或 `auto` | [整体架构](../core-design/architecture.md) |
| LangGraph | 默认编排，12 节点状态图，支持回滚与人工暂停 | [工作流节点](../core-design/nodes.md) |
| Native | 顺序流水线，低开销，适合窗口与跨轮连续性 | [整体架构](../core-design/architecture.md) |
| 决策状态 | 节点返回的 `SUCCESS`、`VALID`、`NEEDS_REPAIR`、`NEEDS_HUMAN` 等 | [工作流节点](../core-design/nodes.md) |
| 检查点 Checkpoint | 工作流中断后可恢复的持久化快照 | [检查点与恢复](../core-design/checkpoint.md) |
| 窗口规划 | 用 `scene_range` 按场景索引分段处理长剧本 | [窗口规划](../advanced/window-planning.md) |
| 人工介入 | 暂停流程、等待审批，再继续、重试、修复或中止 | [人工介入与审批](../advanced/human-in-the-loop.md) |
| NeoTask | 异步任务运行时，负责队列、并发、批次与恢复 | [异步任务](../integrations/neotask.md) |

## 下一步

- 想先跑通：[快速开始](./quick-start.md)
- 想看产物：[端到端示例](./end-to-end.md)
- 想选入口：[入口选型](./entry-guide.md)
