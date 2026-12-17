---
title: "集成指南"
sidebar_label: "集成指南"
description: "PenShot 1.0 的 Python SDK、CLI、REST 接口、返回结构与错误处理。"
keywords: ["集成","Python SDK","REST API","CLI","PenshotFunction","FilmPlan","接口"]
sidebar_position: 1
---

PenShot 提供四种接入方式，共享同一套规划引擎与 `FilmPlan` 契约：

| 方式 | 适用 | 任务治理 |
| --- | --- | --- |
| `penshot.plan()` | 同步、契约优先 | 无 |
| `PenshotFunction` | 异步、并发、批次 | NeoTask |
| CLI | 本地调试、批处理 | 可选任务模式 |
| REST | 跨语言服务 | NeoTask |

## 使用场景

- 需要在 `penshot.plan()`、`PenshotFunction`、CLI 或 REST 之间选择接入方式时，参考顶部对比表。
- 需要在 Python 中同步拿到契约化 `FilmPlan` 时，使用同步 SDK。
- 需要并发、批次、回调、取消与恢复时，使用异步 SDK `PenshotFunction`。
- 需要跨语言服务或前端对接时，使用 REST 接口，并按错误码表处理异常。

## 同步 SDK：`penshot.plan()`

```python
import penshot

film_plan = penshot.plan(
    "场景一 咖啡馆 清晨\n林然坐在窗边读书。",
    policy={
        "max_fragment_duration": 5.0,
        "prompt_length_max": 200,
        "language": "zh",
    },
    metadata={"script_id": "script_001"},
)
```

完整参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `script` | str | 剧本文本，必填 |
| `policy` | `PlanningPolicy` / dict | 规划策略 |
| `metadata` | dict | 业务元数据，可放 `script_id`、`task_id` |
| `engine` | `PlanningEngine` | 显式替换规划引擎 |
| `executor` | `ExecutionPort` | 执行器 |
| `plugin_registry` | `PluginRegistry` | 插件注册表 |
| `scene_range` | `SceneRange` / dict | 窗口规划 |
| `continuity_context` | dict | 跨轮连续性上下文 |
| `asset_manifest` | dict | 资产回填清单 |
| `required_capabilities` | list | 能力要求 |
| `pipeline` | str | `auto` / `langgraph` / `native` |

行为：

- 返回通过 Schema 与生产语义校验的 `FilmPlan`。
- 固定走规则路径（`enable_llm=False`），不依赖 LLM 密钥。
- 错误以异常抛出，例如 `ContractValidationError`、`CapabilityNegotiationError`、`ValueError`。

## 异步 SDK：`PenshotFunction`

```python
from penshot.sdk import create_penshot_agent

agent = create_penshot_agent(
    max_concurrent=10,
    queue_size=1000,
)
```

### 方法

| 方法 | 返回 | 说明 |
| --- | --- | --- |
| `breakdown_script(...)` | `PenshotResult` | 同步等待完成 |
| `breakdown_script_async(...)` | `str` | 提交任务，返回 `task_id` |
| `get_task_status(task_id)` | dict \| None | 状态、阶段、进度 |
| `get_task_result(task_id)` | `PenshotResult` \| None | 结果 |
| `wait_for_result(task_id, timeout)` | `PenshotResult` \| None | 同步等待 |
| `wait_for_result_async(...)` | `PenshotResult` | 异步等待 |
| `cancel_task(task_id)` | bool | 取消 |
| `batch_breakdown(...)` | `list[PenshotResult]` | 批量同步 |
| `batch_breakdown_async(...)` | `list[PenshotResult]` | 批量异步 |
| `get_queue_status()` | dict | 队列状态 |
| `get_stats()` | dict | 统计 |
| `set_max_concurrent(n)` | None | 设置并发；NeoTask 下运行中调整会抛出 `NotImplementedError` |
| `shutdown()` | None | 等待任务后关闭 |

`breakdown_script_async` 参数：

| 参数 | 说明 |
| --- | --- |
| `script_text` | 剧本文本 |
| `script_id` | 同一剧本的不同请求可复用 |
| `style` | 视频风格 |
| `language` | `zh` / `en` |
| `callback` | 完成回调，接收 `PenshotResult` |
| `priority` | `CRITICAL` / `HIGH` / `NORMAL` / `LOW` |
| `asset_manifest` | 资产回填清单 |

### `PenshotResult`

| 字段 | 说明 |
| --- | --- |
| `task_id` | 任务标识 |
| `success` | 是否成功 |
| `status` | `pending` / `scheduled` / `running` / `waiting` / `success` / `failed` / `cancelled` / `timeout` |
| `data` | 业务数据 |
| `error` | 错误信息 |
| `processing_time_ms` | 耗时 |

### `data` 结构

| 键 | 内容 |
| --- | --- |
| `film_plan` | 精简后的 `FilmPlan` |
| `script_analysis` | 解析结果 |
| `shot_sequence` | 镜头序列 |
| `fragment_sequence` | 片段序列 |
| `instructions` | 兼容指令集，含 `route_plan` 与 `asset_plan` |
| `audit_report` | 质量报告 |
| `continuity_issues` | 连续性问题 |
| `asset_plan` | 资产计划 |
| `asset_manifest` | 资产回填清单 |
| `warnings` | 告警 |
| `metadata` | 质量门禁、修订号、耗时等 |

## CLI

| 命令 | 作用 |
| --- | --- |
| `penshot breakdown <script>` | 提交分镜任务 |
| `penshot breakdown -f script.txt --sync` | 从文件读取并同步等待 |
| `penshot status <task_id>` | 查询状态 |
| `penshot result <task_id>` | 获取结果 |
| `penshot cancel <task_id>` | 取消任务 |
| `penshot batch ...` | 批量处理 |
| `penshot queue-status` | 队列状态 |
| `penshot serve` | 启动 MCP |
| `penshot serve-rest` | 启动 REST |

`breakdown` 常用参数：

| 参数 | 说明 |
| --- | --- |
| `-f, --file` | 从文件读取剧本 |
| `-o, --output` | 输出文件 |
| `--language zh\|en` | 输出语言 |
| `--sync` | 同步等待 |
| `--wait` | 异步模式等待完成 |
| `--timeout` | 超时秒数 |
| `-v, --verbose` | 详细日志 |

## REST

### 基础信息

- Base URL：`/api/v1`
- 交互文档：`/docs`
- 健康检查：`/health`（根路径与 `/api/v1/health` 都可用）
- 请求与响应均为 JSON

### 分镜接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/storyboard` | 异步提交 |
| POST | `/storyboard/sync` | 同步等待 |
| POST | `/storyboard/batch` | 批量异步 |
| POST | `/storyboard/batch/sync` | 批量同步 |
| GET | `/batch/status/{batch_id}` | 批次状态 |
| GET | `/batch/result/{batch_id}` | 批次结果 |

提交请求：

```json
{
  "script": "场景一 咖啡馆 清晨\n林然坐在窗边读书。",
  "script_id": "script_001",
  "language": "zh",
  "style": "realistic",
  "callback_url": "https://example.com/callback",
  "asset_manifest": null,
  "config": {}
}
```

`config` 会被服务端清洗，避免外部调用方修改敏感字段。

### 任务接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/status/{task_id}` | 任务状态 |
| GET | `/result/{task_id}` | 任务结果 |
| DELETE | `/task/{task_id}` | 取消任务 |
| GET | `/tasks` | 任务列表（分页） |
| GET | `/pending-tasks` | 未完成任务 |
| POST | `/recover-tasks` | 恢复未完成任务 |
| GET | `/queue/status` | 队列状态 |
| GET | `/stats` | 统计 |
| GET | `/health` | 健康检查 |
| GET | `/config` | 公开配置 |
| GET | `/languages` | 支持语言 |

### 审批接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/task/{task_id}/approval` | 读取审批上下文 |
| POST | `/task/{task_id}/approve` | 提交审批 |

详见[人工介入与审批](../advanced/human-in-the-loop.md)。

### 响应

```json
{
  "task_id": "task_abc",
  "script_id": "script_001",
  "status": "success",
  "success": true,
  "data": { "film_plan": { "schema_version": "1.0" } },
  "message": null,
  "processing_time_ms": 1830,
  "created_at": "2026-12-13T06:00:00Z",
  "completed_at": "2026-12-13T06:00:01Z"
}
```

### 错误码

| 状态码 | 场景 |
| --- | --- |
| 400 | 请求参数非法、任务不在可审批状态 |
| 404 | 任务不存在、审批上下文不存在 |
| 409 | 审批响应与当前干预不匹配、信号提交失败 |
| 422 | Pydantic 校验失败 |
| 500 | 服务端异常 |

## 配置对象

`ShotConfig` 常用字段：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `enable_llm` | `True` | 是否使用 LLM |
| `max_total_loops` | `20` | 总循环上限 |
| `max_shot_duration` | `60.0` | 镜头最大时长 |
| `min_shot_duration` | `1.0` | 镜头最小时长 |
| `max_fragment_duration` | `5.0` | 片段最大时长 |
| `max_prompt_length` | `200` | 提示词最大长度 |
| `human_intervention_mode` | `interactive` | 人工介入模式 |
| `human_intervention_timeout` | `300` | 审批超时 |
| `checkpoint_mode` | `auto` | 检查点模式 |
| `required_capabilities` | `[]` | 能力要求 |

## 安全

- REST 层会清洗 `ShotConfig`，限制外部修改敏感配置。
- `callback_url` 经过 SSRF 校验，只允许安全目标。
- API Key 支持 `${ENV_VAR}` 引用，避免明文写入配置。
- 审批接口使用 `intervention_id` 防止旧响应覆盖新干预。

## 注意事项与建议

- `penshot.plan()` 固定走规则路径（`enable_llm=False`）且不需要密钥；错误以 `ContractValidationError`、`CapabilityNegotiationError`、`ValueError` 等异常抛出。
- NeoTask 下运行中调用 `set_max_concurrent()` 会抛出 `NotImplementedError`，并发数应在构造时确定。
- REST 的 `config` 会被服务端清洗，`callback_url` 经 SSRF 校验；不要试图通过 `config` 修改检查点目录等基础设施字段。
- 审批接口使用 `intervention_id` 防止旧响应覆盖新干预，不匹配时返回 409；任务不存在返回 404，参数非法返回 400。
- 任务未完成时 `get_task_result` 返回 `None`，需要阻塞等待时使用 `wait_for_result` 或 `wait_for_result_async`。

## 相关文档

- [共享契约](../core-design/contracts.md)
- [命令行工具](./cli.md)
- [异步任务（NeoTask）](./neotask.md)
- [MCP 服务](./mcp.md)
- [插件开发](./plugins.md)
- [Docker 部署](../getting-started/docker.md)
