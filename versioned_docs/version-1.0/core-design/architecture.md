---
title: "整体架构"
sidebar_label: "整体架构"
description: "PenShot 1.0 的分层结构、模块职责、依赖方向、请求链路与双编排设计。"
keywords: ["PenShot 架构","分层架构","端口适配器","LangGraph","Native","依赖方向"]
sidebar_position: 1
---

1.0 的架构目标只有两个：**让核心规划逻辑不依赖具体接入方式**，以及**让扩展通过端口与插件完成，而不是修改核心代码**。

## 分层结构

<div class="mermaid">flowchart TB
    subgraph Entry[接入层 adapters]
        SDK[Python SDK]
        CLI[CLI]
        REST[REST]
        MCP[MCP]
        TASK[NeoTask 任务执行]
    end
    subgraph App[应用层]
        FACADE[penshot.plan]
        RUNTIME[CommunityRuntime]
        ENGINE[CommunityEngine]
        EXEC[CreateShotPlan / ExecutionPort]
    end
    subgraph Ports[端口层 engine.ports]
        P1[PlanningEngine]
        P2[KnowledgePort]
        P3[MemoryPort]
        P4[CachePort]
        P5[ModelAdapterPort]
        P6[TaskRuntimePort]
        P7[StageFactoryPort]
    end
    subgraph Impl[实现层]
        LG[LangGraph Workflow]
        NATIVE[NativeCommunityPipeline]
        AGENTS[agents]
        PROVIDERS[providers]
        HARNESS[harness]
        PLUGINS[plugins]
    end
    subgraph Core[领域与契约 core]
        CONTRACT[FilmPlan 契约]
        DOMAIN[规划策略 / 阶段 / 任务状态]
        VALID[Schema 与生产语义校验]
    end
    Entry --&gt; App
    App --&gt; Ports
    Ports --&gt; Impl
    Impl --&gt; Core
    Plugins[plugins SPI] -.-&gt; Ports</div>

## 模块职责

| 目录 | 职责 | 典型内容 |
| --- | --- | --- |
| `core/` | 领域与契约，不依赖外部框架 | `FilmPlan` 绑定、`PlanningPolicy`、`SceneRange`、`PlanStage`、契约校验 |
| `engine/ports/` | 稳定端口与协议 | `PlanningEngine`、`KnowledgePort`、`MemoryPort`、`TaskRuntimePort`、`STAGE_SPECS` |
| `engine/community/` | 社区版端口实现与装配 | `CommunityRuntime`、`CommunityEngine`、LangGraph 工作流、Native 流水线 |
| `agents/` | 业务智能体 | 剧本解析、镜头规划、片段切分、提示词生成、质量审查、连续性 |
| `providers/` | 可插拔能力实现 | LLM 客户端、模型能力注册表、模型路由、缓存、资产、记忆与检索 |
| `harness/` | 执行治理 | 上下文、人工决策、SSRF 与请求配置清洗、安全策略 |
| `adapters/` | 接入适配 | SDK、CLI、FastAPI 路由、MCP stdio、NeoTask 任务适配 |
| `plugins/` | 扩展 SPI | 清单模型、注册表、能力/增强/端口声明、插件测试工具 |

## 依赖方向

```text
adapters  →  engine.community  →  engine.ports  →  core
                ↓                    ↑
             agents / providers / harness
                ↓
             core.contracts / core.domain
```

约束：

- `core` 不 import `engine`、`agents`、`adapters`。
- `engine.ports` 只依赖 `core`，不依赖具体实现。
- `agents` 与 `providers` 可以使用 `core` 与端口协议，但不能反向依赖接入层。
- `adapters` 负责把外部协议转换为调用参数，不承载业务规则。
- `plugins` 只依赖公共 API、`core.contracts` 与端口声明，不依赖智能体私有实现。

## 一次同步规划的链路

<div class="mermaid">sequenceDiagram
    participant C as 调用方
    participant F as penshot.plan
    participant R as CommunityRuntime
    participant E as PlanningEngine
    participant X as CreateShotPlan
    participant P as 编排实现
    C-&gt;&gt;F: script + policy
    F-&gt;&gt;F: 解析插件 planning_engine 端口
    F-&gt;&gt;R: 构造运行时
    R-&gt;&gt;R: 解析 knowledge/memory/cache/model_adapter
    R-&gt;&gt;E: 按 pipeline 选择引擎
    R-&gt;&gt;X: execute(PlanningRequest)
    X-&gt;&gt;E: plan(request)
    E-&gt;&gt;P: LangGraph 或 Native
    P--&gt;&gt;E: FilmPlan
    E--&gt;&gt;X: FilmPlan
    X--&gt;&gt;C: FilmPlan</div>

`CreateShotPlan` 是应用层用例，负责把 `PlanningRequest` 交给 `PlanningEngine`，并通过 `ExecutionPort` 控制执行方式（默认内联执行）。

## 双编排

### LangGraph（默认）

- 12 个节点，覆盖解析、资产、镜头、片段、提示词、路由、质量、连续性、人工、错误、循环与输出。
- 条件边决定回滚到哪个阶段；质量与连续性问题可以回到来源阶段修复。
- 支持检查点、暂停/恢复与人工审批。
- 适合完整规划、需要审计循环与恢复能力的场景。

### Native（快速路径）

- 按固定阶段顺序执行，不建立状态图。
- 适合 `scene_range` 窗口规划与 `continuity_context` 跨轮连续性。
- 开销更低，但没有节点级回滚与人工暂停。

选择规则：

| 条件 | 默认引擎 |
| --- | --- |
| `pipeline="langgraph"` | LangGraph |
| `pipeline="native"` | Native |
| `pipeline="auto"` 且存在 `scene_range` 或 `continuity_context` | Native |
| `pipeline="auto"` 且无上述上下文 | LangGraph |

## 同步与异步两条入口

<div class="mermaid">flowchart LR
    subgraph Sync[同步]
        A[penshot.plan] --&gt; B[CommunityRuntime] --&gt; C[CreateShotPlan] --&gt; D[LangGraph / Native]
    end
    subgraph Async[异步]
        E[REST / MCP / PenshotFunction] --&gt; F[TaskFactory] --&gt; G[NeoTask TaskPool] --&gt; H[MultiAgentPipeline]
    end
    D --&gt; I[FilmPlan]
    H --&gt; J[FilmPlan + 兼容视图]</div>

- 同步入口直接返回 `FilmPlan`，错误以异常抛出。
- 异步入口返回 `task_id`，通过状态、结果、审批与恢复接口消费。
- 两条路径最终都产出同一契约，差异只在任务治理与兼容视图。

## 配置与装配

- `CommunityRuntime` 负责端口解析，优先级为：**显式注入 > 插件提供 > 社区默认实现**。
- 知识、记忆、缓存、模型适配器都有默认空实现或内存实现，核心安装不要求外部存储。
- 能力要求在运行时启动阶段协商，缺失能力会在执行前失败，而不是执行到一半才报错。
- 插件通过 `PluginRegistry` 注入，核心不直接引用插件实现。

## 扩展点

| 扩展点 | 方式 | 适用场景 |
| --- | --- | --- |
| 规划引擎 | 实现 `PlanningEngine` 并注入 | 替换整条规划流程 |
| 端口实现 | 提供 `KnowledgePort`、`MemoryPort`、`CachePort` 等 | 接入外部存储或检索 |
| Stage | 实现 `StageFactoryPort` 包装内置 Stage | 替换单个业务阶段 |
| 能力 | 声明 `Capability` | 为宿主提供可协商能力 |
| `FilmPlan` 增强 | 注册 `before` / `after` 增强器 | 补充字段、校验或下游适配 |

详见[插件开发](../integrations/plugins.md)与[运行时装配](./runtime.md)。
