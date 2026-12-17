---
title: "引擎层"
sidebar_label: "引擎层"
description: "engine 的三块职责：端口目录、执行器与 Native 流水线，以及工作流的支撑组件与失败边界。"
keywords: ["engine","端口","ExecutionPort","NativeCommunityPipeline","LangGraph","响应映射"]
sidebar_position: 5
---

`engine` 回答“规划如何被执行”，分为三块：

| 子目录 | 职责 |
| --- | --- |
| `engine/ports` | 冻结的协议、默认实现与端口解析 |
| `engine/execution` | 用例执行器与 Stage 顺序执行 |
| `engine/community` | 社区装配、Native 流水线与 LangGraph 工作流 |

对外装配视角见[运行时装配](./runtime.md)，节点语义见[工作流节点](./nodes.md)。

## 使用场景

- 需要了解插件可以使用哪些端口时，查看 `PortName` 冻结端口目录。
- 需要同步执行一次规划用例时，由 `CreateShotPlan` 调用 `PlanningEngine.plan()` 并经 `ExecutionPort` 执行。
- 需要不依赖 LangGraph 的顺序执行时，使用 `NativeCommunityPipeline`。
- 需要查看任务结果各字段来源时，参考响应映射把 `FilmPlan` 转换为任务结果的方式。

## 端口目录

`PortName` 是社区承诺给插件的**冻结端口集合**，未登记的端口名会被拒绝。

| 端口 | 协议 | 消费者 |
| --- | --- | --- |
| `knowledge` | `KnowledgePort` | 运行时、Native、工作流 |
| `memory` | `MemoryPort` | 运行时、工作流 |
| `cache` | `CachePort` | 运行时、工作流、LLM 缓存 |
| `model_adapter` | `ModelAdapterPort` | 运行时、工作流 |
| `planning_engine` | `PlanningEngine` | `sdk.facade.plan` |
| `workflow_factory` / `human_decision` | 对应 Port | NeoTask 任务工厂 |
| `stage_factory` | `StageFactoryPort` | `CommunityEngine` |
| `checkpoint_store` / `observability_exporter` | 对应 Port | `MultiAgentPipeline` |

每个 `PortSpec` 同时声明协议、消费者与版本（`SPI_VERSION="1.0"`）。解析优先级统一为：**显式注入 > 插件提供 > 社区默认实现**。

## 执行器

| 组件 | 作用 |
| --- | --- |
| `CreateShotPlan` | 接收 `PlanningRequest`，调用 `PlanningEngine.plan()`，经 `ExecutionPort` 执行并返回 `FilmPlan` |
| `InlineExecutionAdapter` | 默认执行器，在当前线程或事件循环内跑 |
| `StageRunner` | 顺序执行 Stage，同步/异步统一调用，失败向上抛出 |

执行器不含业务规则，也不构造智能体。

## Native 流水线

`NativeCommunityPipeline` 只串联社区核心 Stage，不依赖 LangGraph、任务队列、检查点或工件落盘。

<div class="mermaid">flowchart LR
    A[before 增强] --&gt; B[剧本解析] --&gt; C[窗口截取] --&gt; D[镜头规划] --&gt; E[片段切分] --&gt; F[提示词转换] --&gt; G[质量审查] --&gt; H[连续性检查] --&gt; I[跨窗口合并] --&gt; J[after 增强]</div>

- `scene_range` 在解析后截取场景，并给镜头/片段 ID 加前缀。
- 解析与提示词结果写入知识端口，失败只告警。
- 连续性可读取 `continuity_context`，并把锚点写回记忆端口。
- 任一 Stage 返回 `None` 会抛出 `CommunityPlanningError`。

## 工作流支撑组件

| 组件 | 职责 |
| --- | --- |
| `workflow_orchestrator` / `workflow_nodes` / `workflow_decision` | 图执行、12 个节点与条件边 |
| `workflow_state_types` / `workflow_memory` | 状态、循环计数、阶段记忆 |
| `workflow_error_handler` | 错误分类、严重级别与处理动作 |
| `workflow_output_fixer` / `workflow_film_plan` | `FilmPlan` 组装、投影与兼容视图修复 |
| `workflow_checkpointer` / `workflow_plugin_host` / `workflow_logger` | 检查点、插件接入与结构化日志 |

### 错误模型

| 维度 | 取值 |
| --- | --- |
| 错误类型 | `network`、`timeout`、`rate_limit`、`validation`、`config`、`business`、`unknown` |
| 严重级别 | `low`、`medium`、`high`、`critical` |
| 处理动作 | `retry`、`delay_retry`、`repair`、`human`、`abort`、`ignore` |

类型决定动作，级别决定是否升级；配置错误默认 `critical`，网络错误默认 `high`。

### 输出修复

`workflow_output_fixer` 优先读规范聚合根 `domain.film_plan`，投影出 `parsed_script`、`shot_sequence`、`fragment_sequence`、`instructions`、`audit_report`；只有规范视图缺失才回退旧 checkpoint 扁平字段，并修正片段序号与时间轴。

## 响应映射

`engine/community/response.py` 把 `FilmPlan` 转换为任务结果：`film_plan`、`script_analysis`、`shot_sequence`、`fragment_sequence`、`instructions`、`audit_report`、`asset_plan`、`continuity_issues`。`plan_to_breakdown` 供同步路径使用，返回与异步任务一致的键。

## 失败与边界

| 场景 | 行为 |
| --- | --- |
| Stage 返回 `None` | 抛 `CommunityPlanningError` |
| 剧本为空 | 抛 `ValueError` |
| 端口名未登记 / 插件端口未授权 | 注册或解析期拒绝 |
| 旧 checkpoint 字段不兼容 | 回退规范视图或重建 |
| SQLite 不可用 | 检查点降级内存 |

## 注意事项与建议

- Stage 返回 `None` 会抛 `CommunityPlanningError`，空剧本抛 `ValueError`；调用前先做输入非空检查。
- 端口名必须先在 `PortName` 登记，未登记的端口名或未授权的插件端口会在注册 / 解析期被拒绝。
- Native 流水线没有节点级回滚与检查点；需要审计或恢复时使用 LangGraph。
- 输出修复优先读规范聚合根 `domain.film_plan`，只在缺失时才回退旧 checkpoint 字段；不要依赖遗留扁平字段。
- SQLite 不可用时检查点会降级为内存，进程重启后无法恢复，生产环境应确保 `data` 目录可写。
