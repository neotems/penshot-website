---
title: "MCP 服务"
sidebar_label: "MCP 服务"
description: "PenShot 1.0 的 MCP stdio 服务、7 个工具、参数与客户端配置。"
keywords: ["MCP","Model Context Protocol","stdio","工具","breakdown_script","客户端配置"]
sidebar_position: 2
---

PenShot 通过 stdio 暴露 MCP 服务，让支持 MCP 的客户端直接调用分镜工具。服务端是一个轻量 JSON-RPC 循环，日志全部写入 `stderr`，不会污染协议输出。

## 使用场景

- 在 Claude Desktop、IDE 或 Agent 中直接调用分镜工具时，使用 MCP 入口。
- 需要一次调用立即拿到结果时，使用 `breakdown_script` 的 `wait=true` 同步模式。
- 需要提交、轮询、取消或查看队列与统计时，使用异步模式配合任务工具。

## 启动

```bash
pip install "penshot[task]"
penshot serve
```

服务启动后监听标准输入输出，客户端通过 `tools/list` 与 `tools/call` 调用。

## 客户端配置

以 Claude Desktop 或兼容客户端为例：

```json
{
  "mcpServers": {
    "penshot": {
      "command": "penshot",
      "args": ["serve"],
      "env": {
        "PENSHOT_LLM__DEFAULT__BASE_URL": "https://api.deepseek.com",
        "PENSHOT_LLM__DEFAULT__API_KEY": "sk-xxxxxxxx",
        "PENSHOT_LLM__DEFAULT__MODEL_NAME": "deepseek-chat"
      }
    }
  }
}
```

如果使用虚拟环境，把 `command` 指向虚拟环境中的 `penshot` 可执行文件。

## 工具列表

| 工具 | 作用 |
| --- | --- |
| `breakdown_script` | 将剧本拆分为分镜序列 |
| `get_task_status` | 获取任务状态 |
| `get_task_result` | 获取任务结果 |
| `cancel_task` | 取消任务 |
| `list_tasks` | 列出任务 |
| `get_queue_status` | 获取队列状态 |
| `get_stats` | 获取统计信息 |

## `breakdown_script`

参数：

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `script` | string | 必填 | 剧本文本 |
| `language` | `zh` / `en` | `zh` | 剧本语言 |
| `wait` | bool | `false` | 是否同步等待完成 |
| `timeout` | number | `300` | 同步等待超时（秒） |
| `asset_manifest` | object | 无 | 资产回填清单 |

### 异步模式（默认）

`wait=false`：

```json
{
  "task_id": "task_abc",
  "status": "pending",
  "message": "任务已提交"
}
```

随后用 `get_task_status` 与 `get_task_result` 轮询。

### 同步模式

`wait=true`：

- 不经过任务队列。
- 直接调用原生同步规划，返回兼容 breakdown 结构。
- 适合一次调用、立即拿结果的客户端。

```json
{
  "task_id": "task_abc",
  "status": "completed",
  "success": true,
  "data": {
    "film_plan": {"schema_version": "1.0"},
    "instructions": {},
    "asset_plan": {}
  },
  "error": null,
  "processing_time_ms": 1830
}
```

## 其他工具

### `get_task_status`

```json
{"task_id": "task_abc"}
```

返回：

```json
{
  "task_id": "task_abc",
  "status": "running",
  "stage": "segmenting",
  "stage_name": "拆分镜头中",
  "progress": 45.0,
  "current_stage": "segmenting",
  "stages_progress": {
    "解析剧本中": {"code": "parsing_script", "progress": 100, "status": "completed"}
  },
  "error": null
}
```

任务不存在时返回 `{"task_id": "...", "status": "not_found"}`。

### `get_task_result`

```json
{"task_id": "task_abc"}
```

返回 `task_id`、`success`、`status`、`data`、`error`、`processing_time_ms` 与时间戳。未完成时可能返回 `not_found` 或空结果。

### `cancel_task`

```json
{"task_id": "task_abc"}
```

返回：

```json
{"task_id": "task_abc", "cancelled": true}
```

### `list_tasks`

```json
{"limit": 20}
```

返回任务摘要列表，包含 `task_id`、`status`、`stage`、`progress`、`created_at`。

### `get_queue_status`

返回队列长度、活跃任务等运行时信息。

### `get_stats`

返回任务运行时的累计统计。

## 协议细节

服务端处理两类方法：

| 方法 | 行为 |
| --- | --- |
| `tools/list` | 返回工具名称、描述与参数 schema |
| `tools/call` | 执行工具并返回 `content[0].text` 的 JSON 字符串 |

错误以 JSON-RPC `error` 返回，包含 `code` 与 `message`。

## 日志与调试

- 所有日志写入 `stderr`，客户端不会把它当成协议数据。
- MCP 初始化日志包括 `Penshot MCP Server initializing...` 与 `ready`。
- 如果客户端收不到响应，先确认服务进程没有把普通日志写到 `stdout`。

## 限制

- MCP 服务使用任务运行时；需要安装 `penshot[task]`。
- 同步模式绕过队列，因此没有任务状态与人工审批上下文。
- 工具参数 schema 目前只对 `breakdown_script` 显式声明，其他工具按空对象处理。
- MCP 不负责流式输出；长任务建议使用异步模式 + 轮询。

## 注意事项与建议

- 需要安装 `penshot[task]`；工具参数 schema 目前只对 `breakdown_script` 显式声明，其他工具按空对象处理。
- 同步模式（`wait=true`）绕过队列，没有任务状态与人工审批上下文；长任务建议用异步模式配合 `get_task_status` / `get_task_result` 轮询。
- 所有日志写入 `stderr`；客户端收不到响应时，先确认服务进程没有把普通日志写到 `stdout`。
- MCP 不负责流式输出；任务不存在时返回 `status: "not_found"`，未完成时结果可能为空。
- 使用虚拟环境时，客户端配置中的 `command` 需指向虚拟环境里的 `penshot` 可执行文件。

## 相关实现

- MCP 服务：`adapters/mcp/server.py`
- 同步映射：`engine/community/response.py`
- 任务运行时：`adapters/neotask/`
