---
title: "文档总览"
sidebar_label: "文档总览"
description: "PenShot 1.0 文档入口：从快速开始到架构、契约、插件与多端集成。"
keywords: ["PenShot 文档","1.0","FilmPlan","LangGraph","插件 SPI","快速开始"]
slug: /
sidebar_position: 0
---

PenShot（`story-shot-agent`）是一套面向短剧本的**可验证分镜规划引擎**。它把剧本转换为统一的 `FilmPlan` 契约，包含镜头、片段、提示词、资产计划、模型路由、质量报告与连续性结果，供下游视频生成、资产生产与剪辑工具消费。

当前文档基线为 **v1.x（1.0.0）**。与 0.x 相比，1.0 重新划分了包结构，默认编排迁移到 LangGraph，新增共享契约快照、插件 SPI、能力协商、窗口规划与 NeoTask 任务治理，同时移除了社区版中的长期记忆、RAG 与内置视频生成能力。

:::note

- 最新版本路径：`/docs/latest/`
- 固定版本路径：`/docs/v1.0/`
- 历史版本：`/docs/v0.4.9/`

版本升级只需调整 `versions.json`，外部链接与导航无需同步修改。

:::

## 第一次使用

| 目标 | 文档 |
| --- | --- |
| 了解 1.0 的定位、能力与边界 | [项目概览](./getting-started/overview.md) |
| 完成安装并跑通第一次规划 | [快速开始](./getting-started/quick-start.md) |
| 看清输出到底长什么样 | [端到端示例](./getting-started/end-to-end.md) |
| 决定用 SDK、CLI、REST 还是 MCP | [入口选型](./getting-started/entry-guide.md) |
| 用容器启动 REST 服务 | [Docker 部署](./getting-started/docker.md) |
| 查一个看不懂的术语 | [术语表](./getting-started/glossary.md) |
| 查看 1.0 的变更与版本策略 | [更新日志](./getting-started/changelog.md) |

## 核心设计

- [整体架构](./core-design/architecture.md)：分层、目录职责、双编排与依赖方向
- [共享契约](./core-design/contracts.md)：`FilmPlan` 结构、Schema 校验与生产语义校验
- [领域模型与词表](./core-design/domain.md)：规划策略、阶段、任务状态与工作流词表
- [能力体系与协商](./core-design/capabilities.md)：能力声明、版本匹配与插件优先级
- [运行时装配](./core-design/runtime.md)：`CommunityRuntime`、端口解析、能力协商
- [引擎层](./core-design/engine.md)：端口目录、执行器、Native 流水线与工作流内部组件
- [智能体层](./core-design/agents.md)：六个智能体的 LLM/规则双实现与降级
- [提供者层](./core-design/providers.md)：LLM 工厂、缓存、文生图、模型适配与资产
- [执行治理层](./core-design/harness.md)：上下文、人工决策、配置清洗与 SSRF 防护
- [插件运行时](./core-design/plugin-runtime.md)：注册、权限、能力、增强与端口解析
- [接入适配层](./core-design/adapters.md)：SDK、CLI、REST、MCP 与 NeoTask 的内部职责
- [公共工具与日志](./core-design/utilities.md)：环境加载、路径、对象转换、哈希与日志配置
- [工作流节点](./core-design/nodes.md)：12 个图节点、条件边、回滚与循环防护
- [一致性与质量](./core-design/consistency.md)：质量门禁、连续性检查与修复回路
- [检查点与恢复](./core-design/checkpoint.md)：SQLite/内存检查点、恢复边界
- [开发者指南](./core-design/dev-guide.md)：本地开发、测试与契约同步

## 进阶能力

- [窗口规划](./advanced/window-planning.md)：按场景索引分段处理长剧本
- [资产计划与交接](./advanced/asset-handoff.md)：声明式资产、下游生成与回填
- [模型路由](./advanced/model-routing.md)：能力注册表、规则匹配与提示词适配
- [首帧与图生视频](./advanced/first-frame.md)：两段式生成与首帧指令
- [人工介入与审批](./advanced/human-in-the-loop.md)：暂停、审批与恢复

## 集成与接口

- [集成指南](./integrations/integration.md)：Python SDK、CLI、REST 与返回结构
- [命令行工具](./integrations/cli.md)：命令、参数、同步/异步模式与批量文件
- [异步任务](./integrations/neotask.md)：队列、优先级、批次、审批与恢复
- [MCP 服务](./integrations/mcp.md)：7 个 MCP 工具与客户端配置
- [插件开发](./integrations/plugins.md)：清单、能力、端口与 `FilmPlan` 增强

## 检索与记忆

- [上下文与本地检索](./knowledge/context-retrieval.md)：短期记忆、模板召回与端口边界

:::tip

如果你只想确认“能不能用”，直接阅读[快速开始](./getting-started/quick-start.md)；如果你要判断“能不能接入现有系统”，先看[共享契约](./core-design/contracts.md)与[集成指南](./integrations/integration.md)。

:::
