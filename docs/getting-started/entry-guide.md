---
title: "入口选型"
sidebar_label: "入口选型"
description: "Python SDK、CLI、REST、MCP 与 NeoTask 五种入口的适用场景、返回形式与依赖对比。"
keywords: ["入口选型","Python SDK","CLI","REST","MCP","NeoTask","接入方式"]
sidebar_position: 4
---

PenShot 的五个入口执行同一套规划逻辑、产出同一份 `FilmPlan`，区别只在**调用方式与任务治理**。

## 使用场景

- 不确定该用 SDK、CLI、REST、MCP 还是 NeoTask 时，用一张表与三个判断问题选型。
- 需要判断是否要排队、调用方是谁、是否需要 LLM 时，按三个判断问题逐一确认。
- 需要参考典型落地方式时，查看常见组合与“不要这样用”。

## 一张表选入口

| 入口 | 适合 | 返回 | 额外依赖 |
| --- | --- | --- | --- |
| `penshot.plan()` | 脚本内单次规划、离线或无需密钥的场景 | 直接返回 `FilmPlan` | 无 |
| `PenshotFunction` | 并发、批次、回调、取消与恢复 | `task_id`，再取状态与结果 | `penshot[task]` |
| CLI | 手工调试、批处理文件、CI 校验 | 终端输出或 `-o` 写文件 | 无 |
| REST | 跨语言服务、前后端分离 | JSON 结果或 `task_id` | `penshot[rest]` |
| MCP | 编辑器与 Agent 调用工具 | 工具结果 | `penshot[task]` |

## 三个判断问题

1. **要不要排队？** 能接受阻塞的单次调用 → SDK 或 REST 同步接口；需要并发、取消、恢复 → `PenshotFunction` 或 REST 异步接口。
2. **调用方是谁？** Python 代码 → SDK；其他语言或前端 → REST；Agent 与 IDE → MCP；人 → CLI。
3. **要不要 LLM？** `penshot.plan()` 固定走规则路径，不需要密钥；需要语义解析与更好的提示词时用任务入口并配置 LLM。

## 常见组合

| 场景 | 组合 |
| --- | --- |
| 本地试跑与调试 | CLI 的 `--sync` |
| 服务端批量出分镜 | REST 异步接口 + NeoTask 队列 |
| 团队内部工具 | SDK 的 `PenshotFunction` + 回调 |
| AI 编辑器插件 | MCP 的 `breakdown_script` 工具 |
| 长剧本分段处理 | 任一入口 + `scene_range` 窗口规划 |

## 不要这样用

- 在 Web 请求里直接调用 `penshot.plan()` 处理长剧本：会占满 worker，应改用异步任务。
- 用 CLI 做高并发生产调度：CLI 面向人工与批处理，没有队列治理。
- 在 MCP 场景自己写轮询：`get_task_status` 与 `get_task_result` 已经封装。

## 注意事项与建议

- 五个入口产出同一 `FilmPlan`，差异只在调用方式与任务治理；升级或迁移入口不需要改下游解析。
- 需要 LLM 语义解析时用任务入口并配置 LLM；`penshot.plan()` 固定规则路径且不需要密钥。
- REST 异步与 `PenshotFunction` 带队列治理，长时间 / 批量任务优先走异步而不是同步阻塞。
- MCP 与任务入口都需要 `penshot[task]`，REST 需要 `penshot[rest]`，按入口补齐依赖。
- 长剧本分段处理统一用 `scene_range` 窗口规划，避免把整本塞进单次调用。

## 下一步

- [快速开始](./quick-start.md)：最小可运行示例
- [端到端示例](./end-to-end.md)：输出长什么样
- [命令行工具](../integrations/cli.md)
- [异步任务](../integrations/neotask.md)
- [MCP 服务](../integrations/mcp.md)
