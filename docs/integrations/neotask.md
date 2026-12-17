---
title: "异步任务（NeoTask）"
sidebar_label: "异步任务（NeoTask）"
description: "PenShot 1.0 的 NeoTask 任务系统：提交、队列、优先级、批次、状态、结果、回调、审批、恢复与存储。"
keywords: ["NeoTask","异步任务","TaskFactory","任务队列","批次","优先级","任务恢复","SQLite","Redis"]
sidebar_position: 4
---

PenShot 的异步执行由 [NeoTask](https://task.helpenx.com/) 提供。它负责队列、并发、优先级、批次、取消、心跳、进度、人工审批挂起与进程重启后的任务恢复；PenShot 只负责一次规划工作流。

## 使用场景

- 需要队列、并发、优先级、批次、取消、心跳与进度时，使用 NeoTask 异步任务。
- 需要人工审批挂起与进程重启后恢复时，依赖任务状态机与检查点。
- 需要服务重启后继续未完成任务时，使用 `startup_with_recovery` 或手动恢复接口。
- 需要多实例共享队列与状态时，把任务存储切到 Redis。

## 边界

| 层 | 负责 |
| --- | --- |
| `TaskFactory` | 装配任务执行器与 PenShot 工作流，提交前完成能力协商 |
| `NeoTaskAdapter` | 把 `MultiAgentPipeline` 适配为 NeoTask 任务，桥接进度、结果与审批 |
| NeoTask `TaskPool` | 队列、worker、存储、心跳、检查点与恢复 |

:::info

任务系统是可选依赖。最小安装可使用同步 `penshot.plan()`；需要队列与恢复时安装 `penshot[task]`。

:::

## 快速开始

```python
from penshot.sdk import create_penshot_agent

agent = create_penshot_agent(
    max_concurrent=10,
    queue_size=1000,
    storage_type="sqlite",          # sqlite / redis / memory
    sqlite_path="data/neotask.db",
)

task_id = agent.breakdown_script_async(
    "场景一 咖啡馆 清晨\n林然坐在窗边读书。",
    priority="HIGH",
    callback=lambda result: print(result.task_id, result.status),
)

status = agent.get_task_status(task_id)
result = agent.wait_for_result(task_id, timeout=300)
```

## 任务生命周期

<div class="mermaid">stateDiagram-v2
    [*] --&gt; pending
    pending --&gt; scheduled: 入队
    scheduled --&gt; running: worker 领取
    running --&gt; waiting: 等待人工审批
    waiting --&gt; scheduled: 提交审批信号
    running --&gt; success: 完成
    running --&gt; failed: 失败
    scheduled --&gt; cancelled: 取消
    running --&gt; cancelled: 取消
    waiting --&gt; cancelled: 取消
    success --&gt; [*]
    failed --&gt; [*]
    cancelled --&gt; [*]</div>

| 状态 | 含义 |
| --- | --- |
| `pending` | 已创建，尚未入队 |
| `scheduled` | 已入队，等待 worker |
| `running` | 正在执行工作流 |
| `waiting` | 等待人工审批 |
| `success` | 成功完成 |
| `failed` | 执行失败 |
| `cancelled` | 已取消 |
| `not_found` | 任务不存在 |
| `timeout` | 等待超时 |

## 提交参数

`TaskFactory.submit()`：

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `script` | str | 必填 | 剧本，不能为空 |
| `script_id` | str | 自动生成 | 同一剧本复用；默认 `SN` + 哈希前缀 |
| `style` | Any | `None` | 视频风格 |
| `config` | `ShotConfig` | 默认配置 | 任务级配置 |
| `language` | `ShotLanguage` | `zh` | 输出语言 |
| `priority` | `TaskPriority` | `NORMAL` | 优先级 |
| `callback` | Callable | `None` | 任务对象回调 |
| `callback_url` | str | `None` | HTTP 回调，经 SSRF 校验 |
| `asset_manifest` | dict | `None` | 资产回填清单 |
| `batch_id` | str | `None` | 批次标识 |
| `batch_index` | int | `None` | 批次序号 |
| `required_capabilities` | list | `None` | 能力要求，提交前协商 |

返回 `(script_id, task_id)`。能力协商失败会直接抛出异常，任务不会进入队列。

### 优先级

| 优先级 | 数值 | 适用 |
| --- | --- | --- |
| `CRITICAL` | 0 | 紧急修复、线上阻塞 |
| `HIGH` | 1 | 用户等待的交互任务 |
| `NORMAL` | 2 | 默认 |
| `LOW` | 3 | 离线批量、预生成 |

## 批次

| 方法 | 说明 |
| --- | --- |
| `batch(scripts, ...)` | 同步批量执行并返回结果列表 |
| `batch_async(scripts, ...)` | 批量提交并异步等待 |
| `batch_submit(scripts, ...)` | 只提交，返回 `batch_id` 与任务列表 |
| `batch_get_status(batch_id)` | 批次内全部状态 |
| `batch_get_results(batch_id)` | 批次内全部结果 |

批次共享 `batch_id`，每个任务带 `batch_index`，便于按顺序消费。

## 状态与结果

### 状态

```python
status = agent.get_task_status(task_id)
```

返回字段：

| 字段 | 说明 |
| --- | --- |
| `task_id` | 任务 ID |
| `status` | 任务状态 |
| `stage` / `current_stage` | 当前阶段代码 |
| `stage_name` | 阶段中文名 |
| `progress` | 0–100 |
| `stages_progress` | 各阶段进度 |
| `error` | 错误信息 |

### 结果

```python
result = agent.get_task_result(task_id)
```

`PenshotResult`：

| 字段 | 说明 |
| --- | --- |
| `task_id` | 任务 ID |
| `success` | 是否成功 |
| `status` | 最终状态 |
| `data` | `film_plan`、兼容视图、资产与告警 |
| `error` | 错误信息 |
| `processing_time_ms` | 处理耗时 |

未完成时返回 `None`；需要阻塞等待时使用 `wait_for_result` 或 `wait_for_result_async`。

## 回调

两种回调：

| 类型 | 触发 | 说明 |
| --- | --- | --- |
| `callback` | 任务结束时 | 接收 `PenshotResult` 或 `TaskResponse` |
| `callback_url` | 任务结束时 | HTTP POST，经 SSRF 校验 |

回调失败不会改变任务最终状态，但会记录错误。HTTP 回调固定到已验证 IP，保留 Host 与 SNI。

## 人工审批

任务进入人工介入时：

1. 状态置为 `waiting`。
2. 审批上下文写入检查点。
3. 通过 `signal_task(task_id, {"decision": ...})` 提交决策。
4. 任务重新入队，从检查点恢复。

相关接口：

| 方法 | 作用 |
| --- | --- |
| `get_pending_approval(task_id)` | 读取审批上下文 |
| `signal_task(task_id, payload)` | 提交审批信号 |

:::warning

NeoTask 不支持动态调整并发。`set_max_concurrent()` 在当前实现会抛出 `NotImplementedError`；并发数必须在构造任务工厂时确定。

:::

## 取消与删除

| 方法 | 行为 |
| --- | --- |
| `cancel_task(task_id)` | 取消排队、执行中或等待中的任务 |
| `delete_task(task_id)` | 删除任务记录并清理工作流 |

取消后不会再唤醒人工审批；删除会清理检查点与关联资源。

## 恢复

### 启动恢复

`startup_with_recovery`：

1. 初始化任务工厂。
2. 查询未完成任务。
3. 恢复 2 小时内、仍可恢复的任务。
4. 输出队列与活跃任务统计。

### 手动恢复

| 方法 | 作用 |
| --- | --- |
| `recover_pending_tasks(max_age_hours=2)` | 批量恢复 |
| `recover_task(task_id)` | 恢复单个任务 |

恢复依赖任务存储与检查点；内存存储无法跨进程恢复。

## 存储

| 存储 | 配置 | 特点 |
| --- | --- | --- |
| SQLite（默认） | `storage_type="sqlite"`、`sqlite_path` | 单机持久化，重启可恢复 |
| Redis | `storage_type="redis"`、`redis_url` | 多实例共享队列与状态 |
| 内存 | `storage_type="memory"` | 最快，进程退出即丢失 |

默认 SQLite 路径为 `data/neotask.db`。Redis 需要显式配置，不会因为启动了 Redis 容器就自动切换。

## 队列与统计

`get_queue_status()`：

| 字段 | 说明 |
| --- | --- |
| `queue_length` / `queue_waiting` | 等待任务数 |
| `active_tasks` | 执行中任务数 |
| `max_concurrent` | 最大并发 |
| `queue_max_size` | 队列容量 |
| `queue_usage_percent` | 队列使用率 |

`get_stats()`：

| 字段 | 说明 |
| --- | --- |
| `total_submitted` | 累计提交 |
| `total_completed` | 累计完成 |
| `total_failed` | 累计失败 |
| `total_cancelled` | 累计取消 |
| `peak_queue_size` | 峰值队列 |
| `avg_wait_time_ms` | 平均等待（当前实现固定 0） |
| `queue_status` | 队列状态 |
| `native` | NeoTask 原始统计 |

## 配置项

`TaskFactory` 构造参数：

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `max_concurrent` | `10` | worker 并发 |
| `queue_size` | `1000` | 队列容量 |
| `default_config` | `ShotConfig()` | 默认任务配置 |
| `default_language` | `zh` | 默认语言 |
| `task_ttl_seconds` | `86400` | 任务保留时间 |
| `storage_type` | `sqlite` | 存储类型 |
| `sqlite_path` | `data/neotask.db` | SQLite 路径 |
| `redis_url` | `None` | Redis 地址 |
| `plugin_registry` | `None` | 插件注册表 |

内部 `TaskPoolConfig` 还启用了：

| 配置 | 值 | 说明 |
| --- | --- | --- |
| `max_retries` | `1` | 任务级兜底重试，不替代工作流内部重试 |
| `retry_delay` | `2.0` | 任务重跑间隔 |
| `enable_checkpoint` | `True` | 人工审批上下文依赖 |
| `enable_heartbeat` | `True` | 心跳 |
| `enable_reclaimer` | `False` | 社区版关闭任务回收器 |
| `running_persist_delay` | `0` | 运行状态立即持久化 |
| `progress_flush_interval` | `0` | 进度立即刷新 |

## REST 对应关系

| REST 接口 | 任务能力 |
| --- | --- |
| `POST /api/v1/storyboard` | 异步提交 |
| `POST /api/v1/storyboard/sync` | 提交并等待 |
| `POST /api/v1/storyboard/batch` | 批量提交 |
| `GET /api/v1/status/{task_id}` | 状态 |
| `GET /api/v1/result/{task_id}` | 结果 |
| `DELETE /api/v1/task/{task_id}` | 取消 |
| `GET /api/v1/tasks` | 任务列表 |
| `GET /api/v1/task/{task_id}/approval` | 审批上下文 |
| `POST /api/v1/task/{task_id}/approve` | 提交审批 |
| `GET /api/v1/pending-tasks` | 未完成任务 |
| `POST /api/v1/recover-tasks` | 恢复 |
| `GET /api/v1/queue/status` | 队列状态 |
| `GET /api/v1/stats` | 统计 |

## 常见问题

| 现象 | 排查 |
| --- | --- |
| 任务一直 `scheduled` | 并发已满或 worker 未启动 |
| 结果为空 | 任务未完成；先查状态或等待 |
| 重启后任务丢失 | 使用了内存存储 |
| 恢复失败 | 检查 SQLite 路径、权限与任务年龄 |
| 审批提交 409 | `intervention_id` 与当前干预不匹配 |
| 回调未触发 | 检查 SSRF 校验与目标可达性 |
| 无法调整并发 | NeoTask 不支持运行中调整 |

## 注意事项与建议

- 默认任务是 SQLite 存储（`data/neotask.db`）；需要 Redis 时显式传入 `storage_type="redis"` 与 `redis_url`。内存存储进程退出即丢失，无法跨进程恢复。
- NeoTask 不支持运行中调整并发，`set_max_concurrent()` 会抛出 `NotImplementedError`，并发数须在构造任务工厂时确定。
- 能力协商在提交前完成，失败会抛异常且任务不进入队列；提交后返回 `(script_id, task_id)`。
- 审批提交返回 409 通常是 `intervention_id` 与当前干预不匹配；回调失败不改变任务最终状态，但会记录错误。
- 恢复依赖任务存储与检查点，`startup_with_recovery` 只恢复 2 小时内仍可恢复的任务；社区版关闭 `enable_reclaimer`。
- 任务级 `max_retries=1` 只是兜底重试，不替代工作流内部重试。

## 相关文档

- [集成指南](./integration.md)
- [CLI](./cli.md)
- [MCP 服务](./mcp.md)
- [检查点与恢复](../core-design/checkpoint.md)
- [人工介入与审批](../advanced/human-in-the-loop.md)
