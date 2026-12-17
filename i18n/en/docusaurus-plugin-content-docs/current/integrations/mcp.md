---
title: "MCP Service"
sidebar_label: "MCP Service"
description: "The MCP stdio service, 7 tools, parameters and client configuration in PenShot 1.0."
keywords: ["MCP","Model Context Protocol","stdio","tools","breakdown_script","client configuration"]
sidebar_position: 2
---

PenShot exposes an MCP service over stdio, so that MCP-capable clients can call the storyboard tools directly. The server is a lightweight JSON-RPC loop; all logs are written to `stderr` and never pollute the protocol output.

## Use Cases

- When calling storyboard tools directly from Claude Desktop, IDEs, or agents, use the MCP entry point.
- When you need an immediate result from a single call, use `breakdown_script` with `wait=true`.
- When you need to submit, poll, cancel, or inspect queue and statistics, use asynchronous mode with the task tools.

## Startup

```bash
pip install "penshot[task]"
penshot serve
```

Once started, the service listens on standard input and output, and clients call it through `tools/list` and `tools/call`.

## Client configuration

Taking Claude Desktop or a compatible client as an example:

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

If you use a virtual environment, point `command` at the `penshot` executable inside that environment.

## Tool list

| Tool | Purpose |
| --- | --- |
| `breakdown_script` | Split a script into a storyboard sequence |
| `get_task_status` | Get the task status |
| `get_task_result` | Get the task result |
| `cancel_task` | Cancel a task |
| `list_tasks` | List tasks |
| `get_queue_status` | Get the queue status |
| `get_stats` | Get statistics |

## `breakdown_script`

Parameters:

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `script` | string | Required | Script text |
| `language` | `zh` / `en` | `zh` | Script language |
| `wait` | bool | `false` | Whether to wait synchronously for completion |
| `timeout` | number | `300` | Synchronous wait timeout (seconds) |
| `asset_manifest` | object | None | Asset backfill manifest |

### Asynchronous mode (default)

`wait=false`:

```json
{
  "task_id": "task_abc",
  "status": "pending",
  "message": "任务已提交"
}
```

Then poll with `get_task_status` and `get_task_result`.

### Synchronous mode

`wait=true`:

- Bypasses the task queue.
- Calls native synchronous planning directly and returns a breakdown-compatible structure.
- Suited to clients that make one call and expect an immediate result.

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

## Other tools

### `get_task_status`

```json
{"task_id": "task_abc"}
```

Returns:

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

When the task does not exist, returns `{"task_id": "...", "status": "not_found"}`.

### `get_task_result`

```json
{"task_id": "task_abc"}
```

Returns `task_id`, `success`, `status`, `data`, `error`, `processing_time_ms` and timestamps. Before completion it may return `not_found` or an empty result.

### `cancel_task`

```json
{"task_id": "task_abc"}
```

Returns:

```json
{"task_id": "task_abc", "cancelled": true}
```

### `list_tasks`

```json
{"limit": 20}
```

Returns a list of task summaries containing `task_id`, `status`, `stage`, `progress` and `created_at`.

### `get_queue_status`

Returns runtime information such as queue length and active tasks.

### `get_stats`

Returns cumulative statistics for the task runtime.

## Protocol details

The server handles two kinds of methods:

| Method | Behavior |
| --- | --- |
| `tools/list` | Returns tool names, descriptions and parameter schemas |
| `tools/call` | Executes a tool and returns a JSON string in `content[0].text` |

Errors are returned as JSON-RPC `error` objects containing `code` and `message`.

## Logging and debugging

- All logs are written to `stderr`, so the client does not treat them as protocol data.
- MCP initialization logs include `Penshot MCP Server initializing...` and `ready`.
- If the client receives no response, first confirm that the service process is not writing ordinary logs to `stdout`.

## Limitations

- The MCP service uses the task runtime; `penshot[task]` must be installed.
- Synchronous mode bypasses the queue, so there is no task status and no human approval context.
- Tool parameter schemas are currently declared explicitly only for `breakdown_script`; other tools are treated as taking an empty object.
- MCP does not handle streaming output; for long tasks, use asynchronous mode plus polling.

## Notes and Recommendations

- `penshot[task]` is required; tool parameter schemas are currently declared explicitly only for `breakdown_script`, while other tools accept an empty object.
- Synchronous mode (`wait=true`) bypasses the queue, so there is no task status or human approval context; for long tasks use async mode with `get_task_status` / `get_task_result` polling.
- All logs are written to `stderr`; if the client receives no response, first confirm the server process does not write ordinary logs to `stdout`.
- MCP does not provide streaming output; a missing task returns `status: "not_found"`, and results may be empty while a task is unfinished.
- When using a virtual environment, point the client `command` at the `penshot` executable inside that environment.

## Related implementation

- MCP service: `adapters/mcp/server.py`
- Synchronous mapping: `engine/community/response.py`
- Task runtime: `adapters/neotask/`
