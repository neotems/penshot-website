---
title: "更新日志"
sidebar_label: "更新日志"
description: "PenShot 1.0.0 的主要变更、与 0.x 的差异，以及版本与契约版本策略。"
keywords: ["更新日志","Changelog","1.0.0","版本策略","FilmPlan 版本"]
sidebar_position: 4
---

## 1.0.0（当前）

1.0.0 是一次架构与契约层面的重构，而不是在 0.x 上叠加功能。

### 架构

- 包结构重组为 `core`、`engine`、`agents`、`providers`、`harness`、`adapters`、`plugins`，依赖方向固定为“接入 → 应用 → 端口 → 实现”。
- 同步用例收敛到 `penshot.plan()` 与 `CommunityRuntime`；异步任务收敛到 NeoTask `TaskFactory`。
- 新增 `CommunityEngine` 作为 Stage 装配点，插件通过 `stage_factory` 端口包装或替换内置 Stage。
- 新增端口体系：`PlanningEngine`、`ExecutionPort`、`KnowledgePort`、`MemoryPort`、`CachePort`、`ModelAdapterPort`、`TaskRuntimePort`、`StageFactoryPort` 等。

### 编排

- 默认编排切换为 LangGraph，包含 12 个节点与条件边，支持节点回滚、质量修复回路、人工暂停/恢复与检查点。
- 新增 Native 快速路径：窗口规划与跨轮连续性上下文自动走 Native，也可显式 `pipeline="native"`。
- 引入节点级循环、阶段重试与全局循环三层防护。

### 契约

- `FilmPlan` 升级为 `schema_version: "1.0"`，补全 `characters`、`scenes`、`assets`、`style_profile`、`story_analysis`、`audio_plan`、`model_route_plan`、`continuity`、`quality_report`、`provenance`、`extensions` 等聚合字段。
- 所有输出在返回前执行 JSON Schema 与生产语义双重校验，拒绝悬空引用、时间轴不一致与非法扩展字段。
- 共享契约快照独立于仓库发布版本，结构版本与包版本解耦。

### 插件

- 新增公共插件 SPI：清单、能力声明、权限、`FilmPlan` before/after 增强、端口提供者。
- 支持通过 Python entry point（`penshot.plugins`）发现插件。
- 新增 Stage 扩展点与最小调用契约，插件不需要 import 私有智能体实现。

### 接入

- Python SDK 新增 `penshot.plan()` 同步门面；`PenshotFunction` 保留任务式 13 个方法。
- REST 新增人工审批、待处理任务、任务恢复、公开配置、语言列表与队列统计接口。
- MCP 提供 7 个工具，`wait=true` 时走原生同步路径。
- CLI 提供 `breakdown`、`status`、`result`、`cancel`、`batch`、`queue-status`、`serve`、`serve-rest`。

### 任务

- 异步任务统一交给 NeoTask，默认 SQLite 存储，可切换 Redis。
- 支持优先级、批次、取消、TTL、队列统计与进程重启后的任务恢复。

### 能力收敛

- 社区版移除长期记忆、RAG、分层检索与内置视频生成。
- 保留短期工作上下文、当前剧本本地词法检索、规则质量审查与基础连续性检查。
- 长剧本跨块合并与增强连续性能力迁移至专业版。

### 迁移提示

| 0.x 用法 | 1.0 用法 |
| --- | --- |
| 直接依赖 `MultiAgentPipeline` | 优先使用 `penshot.plan()` 或 `PenshotFunction` |
| 读取 `data["instructions"]` 作为唯一结果 | 以 `data["film_plan"]` 为准，`instructions` 仅作兼容视图 |
| 依赖 Chroma / 向量库 | 社区版使用 JSON + 词法检索；向量能力由专业版端口提供 |
| 手工维护任务队列 | 使用 NeoTask `TaskFactory` |
| 修改智能体源码扩展流程 | 使用插件能力、端口或 `stage_factory` |

## 0.x 历史

0.x 文档保留在 `/docs/v0.4.9/`。0.x 的核心特征是：以 `MultiAgentPipeline` 为中心、内置三层记忆与 Chroma 向量检索、任务层与工作流层耦合更紧。1.0 不再兼容这些内部实现，但保留 REST/CLI 的常用输入形态与 `instructions` 兼容视图。

## 版本策略

| 版本 | 含义 |
| --- | --- |
| 包版本 | 由 release-please 维护，例如 `1.0.0` |
| 文档版本 | `/docs/v1.0/` 固定快照，`/docs/latest/` 指向最新 |
| 契约版本 | `FilmPlan.schema_version`，当前为 `1.0`，与包版本独立 |

升级包版本不必然升级契约版本；只有结构发生不兼容变化时，`schema_version` 才会提升。
