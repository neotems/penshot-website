---
title: "引擎层"
sidebar_label: "引擎层"
description: "engine 端口目录、执行器、Native 流水线、LangGraph 内部组件、响应映射与检索。"
keywords: ["engine","端口","ExecutionPort","NativeCommunityPipeline","LangGraph","响应映射","工作流内部"]
sidebar_position: 5
---

`engine` 是“规划如何被执行”的实现层，分为三块：

| 子目录 | 职责 |
| --- | --- |
| `engine/ports` | 冻结的协议、默认实现与端口解析 |
| `engine/execution` | 用例执行器与 Stage 顺序执行 |
| `engine/community` | 社区实现的装配、Native 流水线与 LangGraph 工作流 |

运行时装配的对外视角见[运行时装配](./runtime.md)；本页关注内部结构与组件职责。

## 端口目录

`PortName` 是社区承诺给插件的**冻结端口集合**。未登记的端口名会被拒绝，避免插件依赖未承诺的内部扩展点。

| 端口 | 协议 | 消费者 |
| --- | --- | --- |
| `knowledge` | `KnowledgePort` | 运行时、Native、工作流 |
| `memory` | `MemoryPort` | 运行时、工作流 |
| `cache` | `CachePort` | 运行时、工作流、LLM 缓存 |
| `model_adapter` | `ModelAdapterPort` | 运行时、工作流 |
| `planning_engine` | `PlanningEngine` | `sdk.facade.plan` |
| `workflow_factory` | `WorkflowFactoryPort` | NeoTask 任务工厂 |
| `human_decision` | `HumanDecisionPort` | NeoTask 任务工厂 |
| `stage_factory` | `StageFactoryPort` | `CommunityEngine` |
| `checkpoint_store` | `CheckpointStorePort` | `MultiAgentPipeline` |
| `observability_exporter` | `ObservabilityExporterPort` | `MultiAgentPipeline` |

每个 `PortSpec` 同时声明协议、消费者与版本（`SPI_VERSION="1.0"`）。`SPI_DEPRECATIONS` 当前为空；移除任何 SPI 前必须至少保留一个次版本的弃用记录。

解析优先级统一为：

```text
显式注入 > PluginRegistry 提供 > 社区默认实现
```

## 执行器

### `CreateShotPlan`

应用层用例，负责：

1. 接收 `PlanningRequest`。
2. 调用 `PlanningEngine.plan()`。
3. 通过 `ExecutionPort` 决定在哪里执行。
4. 返回 `FilmPlan`。

它不包含业务规则，也不直接构造智能体。

### `ExecutionPort`

| 实现 | 行为 |
| --- | --- |
| `InlineExecutionAdapter` | 在当前线程/事件循环执行，默认 |
| 自定义执行器 | 线程池、进程池、远程运行时 |

### `StageRunner`

按顺序执行 Stage 列表，提供：

- 同步与异步统一调用。
- 单阶段失败时向上抛出，由编排层决定重试或修复。
- 返回值非空校验，避免 `None` 穿透到下游。

## Native 流水线

`NativeCommunityPipeline` 只串联社区核心 Stage，不依赖 LangGraph、任务队列、检查点或工件落盘。

<div class="mermaid">flowchart LR
    A[create_film_plan] --&gt; B[before 增强]
    B --&gt; C[剧本解析]
    C --&gt; D[窗口截取]
    D --&gt; E[写入解析视图]
    E --&gt; F[角色知识写入]
    F --&gt; G[镜头规划]
    G --&gt; H[片段切分]
    H --&gt; I[提示词转换]
    I --&gt; J[提示词知识写入]
    J --&gt; K[质量审查]
    K --&gt; L[连续性检查]
    L --&gt; M[跨窗口状态合并]
    M --&gt; N[after 增强]
    N --&gt; O[返回 FilmPlan]</div>

关键行为：

- 组装顺序由 `create_film_plan` 与 `upsert_*` 投影函数控制，不直接拼字典。
- `scene_range` 在解析后截取场景，并给镜头/片段 ID 加前缀。
- 解析与提示词完成后写入知识端口，失败只告警。
- 连续性检查可使用 `continuity_context` 计算跨窗口问题。
- 连续性锚点可写入记忆端口，供下一次窗口召回。
- 插件 `before` 增强在规划早期执行，`after` 增强在返回前执行。
- 任一 Stage 返回 `None` 会抛出 `CommunityPlanningError`。

## LangGraph 工作流内部

公开节点与决策见[工作流节点](./nodes.md)。工作流目录还包含以下支撑组件：

| 组件 | 职责 |
| --- | --- |
| `workflow_orchestrator.py` | 图执行、状态初始化、事件循环与关闭 |
| `workflow_nodes.py` | 12 个节点实现 |
| `workflow_decision.py` | 条件边与决策路由 |
| `workflow_models.py` | `MultiAgentPipeline` 对外门面 |
| `workflow_state_types.py` | 工作流状态、循环计数、错误状态 |
| `workflow_memory.py` | 阶段结果、统计、问题与成功模式的记忆封装 |
| `workflow_logger.py` | 结构化日志与可观测性导出 |
| `workflow_error_handler.py` | 错误分类、严重级别与处理动作 |
| `workflow_output_fixer.py` | 从 `FilmPlan` 还原旧视图并修复片段输出 |
| `workflow_film_plan.py` | `FilmPlan` 组装、投影与视图转换 |
| `workflow_plugin_host.py` | 插件发现、增强器与端口接入 |
| `workflow_checkpointer.py` | SQLite/内存检查点 |

### 错误模型

`workflow_error_handler` 定义：

| 维度 | 取值 |
| --- | --- |
| 错误类型 | `network`、`timeout`、`rate_limit`、`validation`、`config`、`business`、`unknown` |
| 严重级别 | `low`、`medium`、`high`、`critical` |
| 处理动作 | `retry`、`delay_retry`、`repair`、`human`、`abort`、`ignore` |

错误类型决定动作，严重级别决定是否升级。配置错误默认 `critical`，网络错误默认 `high`。

### 输出修复与兼容视图

`workflow_output_fixer` 的职责不是“猜结果”，而是：

- 优先从 `domain.film_plan` 读取规范聚合根。
- 用 `FilmPlan` 投影出 `parsed_script`、`shot_sequence`、`fragment_sequence`、`instructions`、`audit_report`。
- 只有规范视图缺失时才回退旧 checkpoint 扁平字段。
- 修复片段序号、统计与时间轴，避免旧状态污染新契约。

### 结构化日志

`WorkflowLogger` 记录：

| 类型 | 事件 |
| --- | --- |
| `workflow_start` / `workflow_end` | 工作流生命周期 |
| `node_enter` / `node_exit` | 节点耗时 |
| `decision` | 决策与路由 |
| `retry` | 重试与退避 |
| `human_intervention` | 人工暂停/恢复 |
| `error` | 错误 |
| `performance` / `metric` | 性能与指标 |

日志可同时写入 `ObservabilityExporterPort`，未配置时只写本地日志。

## 响应映射

`engine/community/response.py` 把 `FilmPlan` 转换为任务结果：

| 字段 | 来源 |
| --- | --- |
| `film_plan` | 精简后的契约 |
| `script_analysis` | `FilmPlan` 投影 |
| `shot_sequence` | `FilmPlan` 投影 |
| `fragment_sequence` | `FilmPlan` 投影 |
| `instructions` | 兼容指令集 |
| `audit_report` | 质量报告 |
| `asset_plan` | 资产计划 |
| `continuity_issues` | 连续性问题 |

`plan_to_breakdown` 供同步路径使用，返回与异步任务一致的键，避免调用方区分两套结构。

## 连续性辅助

`engine/community/continuity.py` 提供：

- 严重级别到 `FilmPlan` 问题级别的映射。
- 连续性得分扣减（`ERROR=25`、`WARNING=10`、`INFO=0`）。
- 跨窗口状态合并与缺口检查。
- 把本轮角色/场景锚点写回 `FilmPlan.continuity`。

## 检索实现

`engine/community/retrieval` 提供社区默认实现：

- 剧本知识库（JSON）。
- 词法评分。
- 提示词模板召回。
- 短期记忆管理。

这些实现只在端口未被替换时使用，详见[上下文与本地检索](../knowledge/context-retrieval.md)。

## 失败与边界

| 场景 | 行为 |
| --- | --- |
| Stage 返回 `None` | 抛 `CommunityPlanningError` |
| 剧本为空 | 抛 `ValueError` |
| 端口名未登记 | 注册期拒绝 |
| 插件端口未授权 | 解析失败并告警 |
| 旧 checkpoint 字段不兼容 | 回退规范视图或重建 |
| SQLite 不可用 | 检查点降级内存 |

## 相关实现

- 端口：`engine/ports/`
- 执行器：`engine/execution/`
- 社区实现：`engine/community/`
- 响应映射：`engine/community/response.py`
