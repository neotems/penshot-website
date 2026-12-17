---
title: "整体架构"
sidebar_label: "整体架构"
description: "PenShot 1.0 的分层结构、模块职责、依赖方向与同步/异步两条链路。"
keywords: ["PenShot 架构","分层架构","端口适配器","LangGraph","Native","依赖方向"]
sidebar_position: 1
---

1.0 的架构目标只有两个：**核心规划逻辑不依赖具体接入方式**，**扩展通过端口与插件完成**。

## 使用场景

- 需要理解各模块边界与依赖方向，判断一处改动该落在哪一层。
- 需要在同步与异步两条入口之间取舍，或在 LangGraph 与 Native 双编排之间做选择。
- 需要规划扩展点时，确认通过端口与插件完成，而不是修改核心实现。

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
| `core/` | 领域与契约，不依赖外部框架 | `FilmPlan` 绑定、`PlanningPolicy`、`PlanStage`、契约校验 |
| `engine/ports/` | 稳定端口与协议 | `PlanningEngine`、`KnowledgePort`、`TaskRuntimePort`、`STAGE_SPECS` |
| `engine/community/` | 社区版端口实现与装配 | `CommunityRuntime`、`CommunityEngine`、LangGraph 工作流、Native 流水线 |
| `agents/` | 业务智能体 | 剧本解析、镜头规划、片段切分、提示词生成、质量审查、连续性 |
| `providers/` | 可插拔能力实现 | LLM 客户端、模型能力注册表、缓存、资产、检索 |
| `harness/` | 执行治理 | 上下文、人工决策、配置清洗、SSRF 防护 |
| `adapters/` | 接入适配 | SDK、CLI、FastAPI 路由、MCP stdio、NeoTask 适配 |
| `plugins/` | 扩展 SPI | 清单模型、注册表、能力/增强/端口声明 |

## 依赖方向

```text
adapters  →  engine.community  →  engine.ports  →  core
                ↓                    ↑
             agents / providers / harness
                ↓
             core.contracts / core.domain
```

- `core` 不 import `engine`、`agents`、`adapters`。
- `engine.ports` 只依赖 `core`，不依赖具体实现。
- `agents` 与 `providers` 不能反向依赖接入层。
- `adapters` 只做协议转换，不承载业务规则。
- `plugins` 只依赖公共 API、契约与端口声明。

## 一次同步规划

<div class="mermaid">sequenceDiagram
    participant C as 调用方
    participant F as penshot.plan
    participant R as CommunityRuntime
    participant E as PlanningEngine
    participant P as 编排实现
    C-&gt;&gt;F: script + policy
    F-&gt;&gt;R: 构造运行时
    R-&gt;&gt;R: 解析 knowledge/memory/cache/model_adapter
    R-&gt;&gt;E: 按 pipeline 选择引擎
    R-&gt;&gt;E: plan(PlanningRequest)
    E-&gt;&gt;P: LangGraph 或 Native
    P--&gt;&gt;E: FilmPlan
    E--&gt;&gt;C: FilmPlan</div>

`CreateShotPlan` 是应用层用例：接收 `PlanningRequest`，交给 `PlanningEngine`，用 `ExecutionPort` 控制执行位置（默认内联），不包含业务规则。

## 双编排

| 引擎 | 特点 | 什么时候用 |
| --- | --- | --- |
| LangGraph（默认） | 12 节点状态图，支持节点级回滚、质量修复回路、人工暂停与检查点恢复 | 完整规划、需要审计与恢复 |
| Native | 固定阶段顺序，低开销，无节点级回滚 | `scene_range` 窗口规划、`continuity_context` 跨轮连续性 |

`pipeline` 取值 `langgraph` / `native` / `auto`；`auto` 时带窗口或跨轮上下文走 Native，否则走 LangGraph。节点细节见[工作流节点](./nodes.md)。

## 两条入口

- 同步：`penshot.plan()` 直接返回 `FilmPlan`，错误以异常抛出。
- 异步：REST / MCP / `PenshotFunction` 先返回 `task_id`，通过状态、结果、审批与恢复接口消费。

两条路径最终产出同一契约，差异只在任务治理与兼容视图。

## 装配与扩展

- 端口解析优先级：**显式注入 > 插件提供 > 社区默认实现**，详见[运行时装配](./runtime.md)。
- 知识、记忆、缓存、模型适配器都有默认空实现，核心安装不要求外部存储。
- 扩展方式：实现 `PlanningEngine`、提供端口、通过 `StageFactoryPort` 替换阶段、声明能力、注册 `FilmPlan` 增强器，详见[插件开发](../integrations/plugins.md)。

## 注意事项与建议

- `core` 不 import `engine` / `agents` / `adapters`；反向依赖会被架构测试捕获，改代码前先看依赖方向。
- LangGraph 适合需要审计与恢复的完整规划，Native 适合窗口规划与跨轮连续性；`auto` 会按窗口 / 跨轮上下文自动选择。
- 端口解析优先级固定为「显式注入 > 插件 > 社区默认」，不要在同一运行时里混用两套默认实现。
- 知识、记忆、缓存与模型适配器默认是空实现或内存实现，生产持久化需显式注入端口。
- 两条入口最终产出同一 `FilmPlan` 契约，差异只在任务治理与兼容视图；不要为入口差异复制规划逻辑。
