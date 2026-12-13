---
title: "文档总览"
sidebar_label: "文档总览"
description: "PenShot 文档入口：快速开始、核心设计、进阶能力、集成接口、检索记忆与版本说明。"
keywords: ["PenShot 文档","文档总览","剧本分镜智能体","快速开始","架构设计","API 参考"]
slug: /
sidebar_position: 0
---

<p>PenShot（<code>story-shot-agent</code>）把任意长度的剧本拆成 5 秒级、角色与场景连贯的 AI 视频分镜提示词包，并附带资产计划与模型路由结果。本页是文档入口：<code>/docs/latest/</code> 始终指向最新版本，<code>/docs/v1.0/</code>、<code>/docs/v0.4.9/</code> 保留对应版本的文档快照。</p>

:::note

当前文档基线：**v0.x**（0.4.9 快照）。需要查看最新版本请使用导航栏的版本文档菜单切换到 **v1.x**，或直接访问 <code>/docs/latest/</code>。

:::

## 第一次使用

| 目标 | 文档 |
| --- | --- |
| 5 分钟跑通第一个分镜任务 | [快速开始](./getting-started/quick-start.md) |
| 用容器启动 REST 服务 | [Docker 部署](./getting-started/docker.md) |
| 了解项目定位与能力边界 | [项目概览](./getting-started/overview.md) |
| 按版本查看变更与迁移 | [更新日志](./getting-started/changelog.md) |

## 核心设计

- [技术架构](./core-design/architecture.md)：十二个注册节点、八态决策路由与循环防护
- [工作流节点](./core-design/nodes.md)：八个业务节点的输入、规则与降级
- [一致性策略](./core-design/consistency.md)：一致性契约、资产锚点与修复回路
- [检查点与恢复](./core-design/checkpoint.md)：状态落盘与任务恢复的当前能力
- [核心实现](./core-design/core-implementation.md)：分层结构、记忆与任务池实现
- [开发者指南](./core-design/dev-guide.md)：本地开发、调试与扩展

## 进阶能力

- [资产计划与交接](./advanced/asset-handoff.md)：声明式资产、下游生成与回填
- [模型路由](./advanced/model-routing.md)：能力注册表、路由决策与专属提示词
- [首帧与图生视频](./advanced/first-frame.md)：两段式生成与场景锚定

## 集成与接口

- [集成指南](./integrations/integration.md)：Python SDK、REST API 与返回结构
- [MCP 服务](./integrations/mcp.md)：七个工具契约与客户端配置

## 检索与记忆

- [记忆系统](./knowledge/memory.md)：三层记忆的写入与召回
- [RAG 知识库](./knowledge/rag-knowledge-base.md)：知识库构建与模板检索

:::tip

文档同时提供版本路径与 latest 别名：`/docs/latest/` 等入口始终指向最新版本，升级 PenShot 后无需更换收藏或外部链接；当前页面对应 0.4.9 的文档快照，路径为 `/docs/v0.4.9/`。

:::
