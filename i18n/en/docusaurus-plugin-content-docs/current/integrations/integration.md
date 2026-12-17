---
title: "Integration Guide"
sidebar_label: "Integration Guide"
description: "The Python SDK, CLI, REST endpoints, return structures and error handling in PenShot 1.0."
keywords: ["integration","Python SDK","REST API","CLI","PenshotFunction","FilmPlan","API"]
sidebar_position: 1
---

PenShot offers four integration paths that share the same planning engine and `FilmPlan` contract:

| Path | Best for | Task governance |
| --- | --- | --- |
| `penshot.plan()` | Synchronous, contract-first | None |
| `PenshotFunction` | Asynchronous, concurrency, batches | NeoTask |
| CLI | Local debugging, batch processing | Optional task mode |
| REST | Cross-language services | NeoTask |

## Use Cases

- When choosing between `penshot.plan()`, `PenshotFunction`, CLI, and REST, see the comparison table at the top.
- When you need a contract-validated `FilmPlan` synchronously in Python, use the synchronous SDK.
- When you need concurrency, batches, callbacks, cancellation, and recovery, use the async SDK `PenshotFunction`.
- When integrating cross-language services or frontends, use the REST endpoints and handle errors per the status code table.

## Synchronous SDK: `penshot.plan()`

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

Full parameter list:

| Parameter | Type | Description |
| --- | --- | --- |
| `script` | str | Script text, required |
| `policy` | `PlanningPolicy` / dict | Planning policy |
| `metadata` | dict | Business metadata; may hold `script_id` and `task_id` |
| `engine` | `PlanningEngine` | Explicitly replace the planning engine |
| `executor` | `ExecutionPort` | Executor |
| `plugin_registry` | `PluginRegistry` | Plugin registry |
| `scene_range` | `SceneRange` / dict | Window planning |
| `continuity_context` | dict | Cross-round continuity context |
| `asset_manifest` | dict | Asset backfill manifest |
| `required_capabilities` | list | Capability requirements |
| `pipeline` | str | `auto` / `langgraph` / `native` |

Behavior:

- Returns a `FilmPlan` that has passed schema and production-semantics validation.
- Always takes the rule-based path (`enable_llm=False`) and does not depend on an LLM key.
- Errors are raised as exceptions, for example `ContractValidationError`, `CapabilityNegotiationError` and `ValueError`.

## Asynchronous SDK: `PenshotFunction`

```python
from penshot.sdk import create_penshot_agent

agent = create_penshot_agent(
    max_concurrent=10,
    queue_size=1000,
)
```

### Methods

| Method | Returns | Description |
| --- | --- | --- |
| `breakdown_script(...)` | `PenshotResult` | Synchronously waits for completion |
| `breakdown_script_async(...)` | `str` | Submits a task and returns `task_id` |
| `get_task_status(task_id)` | dict \| None | Status, stage, progress |
| `get_task_result(task_id)` | `PenshotResult` \| None | Result |
| `wait_for_result(task_id, timeout)` | `PenshotResult` \| None | Synchronously waits |
| `wait_for_result_async(...)` | `PenshotResult` | Asynchronously waits |
| `cancel_task(task_id)` | bool | Cancel |
| `batch_breakdown(...)` | `list[PenshotResult]` | Batch, synchronous |
| `batch_breakdown_async(...)` | `list[PenshotResult]` | Batch, asynchronous |
| `get_queue_status()` | dict | Queue status |
| `get_stats()` | dict | Statistics |
| `set_max_concurrent(n)` | None | Set concurrency; runtime changes raise `NotImplementedError` under NeoTask |
| `shutdown()` | None | Waits for tasks, then shuts down |

`breakdown_script_async` parameters:

| Parameter | Description |
| --- | --- |
| `script_text` | Script text |
| `script_id` | Can be reused across requests for the same script |
| `style` | Video style |
| `language` | `zh` / `en` |
| `callback` | Completion callback that receives a `PenshotResult` |
| `priority` | `CRITICAL` / `HIGH` / `NORMAL` / `LOW` |
| `asset_manifest` | Asset backfill manifest |

### `PenshotResult`

| Field | Description |
| --- | --- |
| `task_id` | Task identifier |
| `success` | Whether the task succeeded |
| `status` | `pending` / `scheduled` / `running` / `waiting` / `success` / `failed` / `cancelled` / `timeout` |
| `data` | Business data |
| `error` | Error message |
| `processing_time_ms` | Elapsed time |

### `data` structure

| Key | Content |
| --- | --- |
| `film_plan` | Condensed `FilmPlan` |
| `script_analysis` | Parsing result |
| `shot_sequence` | Shot sequence |
| `fragment_sequence` | Fragment sequence |
| `instructions` | Compatibility instruction set, including `route_plan` and `asset_plan` |
| `audit_report` | Quality report |
| `continuity_issues` | Continuity issues |
| `asset_plan` | Asset plan |
| `asset_manifest` | Asset backfill manifest |
| `warnings` | Warnings |
| `metadata` | Quality gates, revision number, elapsed time and more |

## CLI

| Command | Purpose |
| --- | --- |
| `penshot breakdown <script>` | Submit a storyboard task |
| `penshot breakdown -f script.txt --sync` | Read from a file and wait synchronously |
| `penshot status <task_id>` | Query status |
| `penshot result <task_id>` | Fetch the result |
| `penshot cancel <task_id>` | Cancel a task |
| `penshot batch ...` | Batch processing |
| `penshot queue-status` | Queue status |
| `penshot serve` | Start MCP |
| `penshot serve-rest` | Start REST |

Common `breakdown` parameters:

| Parameter | Description |
| --- | --- |
| `-f, --file` | Read the script from a file |
| `-o, --output` | Output file |
| `--language zh\|en` | Output language |
| `--sync` | Wait synchronously |
| `--wait` | Wait for completion in asynchronous mode |
| `--timeout` | Timeout in seconds |
| `-v, --verbose` | Verbose logging |

## REST

### Basics

- Base URL: `/api/v1`
- Interactive documentation: `/docs`
- Health check: `/health` (available both at the root path and at `/api/v1/health`)
- Requests and responses are JSON

### Storyboard endpoints

| Method | Path | Description |
| --- | --- | --- |
| POST | `/storyboard` | Submit asynchronously |
| POST | `/storyboard/sync` | Wait synchronously |
| POST | `/storyboard/batch` | Batch, asynchronous |
| POST | `/storyboard/batch/sync` | Batch, synchronous |
| GET | `/batch/status/{batch_id}` | Batch status |
| GET | `/batch/result/{batch_id}` | Batch result |

Submit request:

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

`config` is sanitized by the server so that external callers cannot modify sensitive fields.

### Task endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/status/{task_id}` | Task status |
| GET | `/result/{task_id}` | Task result |
| DELETE | `/task/{task_id}` | Cancel a task |
| GET | `/tasks` | Task list (paginated) |
| GET | `/pending-tasks` | Unfinished tasks |
| POST | `/recover-tasks` | Recover unfinished tasks |
| GET | `/queue/status` | Queue status |
| GET | `/stats` | Statistics |
| GET | `/health` | Health check |
| GET | `/config` | Public configuration |
| GET | `/languages` | Supported languages |

### Approval endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/task/{task_id}/approval` | Read the approval context |
| POST | `/task/{task_id}/approve` | Submit an approval |

See [Human Intervention and Approval](../advanced/human-in-the-loop.md) for details.

### Response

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

### Error codes

| Status code | Scenario |
| --- | --- |
| 400 | Invalid request parameters, or the task is not in an approvable state |
| 404 | The task does not exist, or the approval context does not exist |
| 409 | The approval response does not match the current intervention, or the signal submission failed |
| 422 | Pydantic validation failed |
| 500 | Server-side exception |

## Configuration object

Common `ShotConfig` fields:

| Field | Default | Description |
| --- | --- | --- |
| `enable_llm` | `True` | Whether to use an LLM |
| `max_total_loops` | `20` | Total loop limit |
| `max_shot_duration` | `60.0` | Maximum shot duration |
| `min_shot_duration` | `1.0` | Minimum shot duration |
| `max_fragment_duration` | `5.0` | Maximum fragment duration |
| `max_prompt_length` | `200` | Maximum prompt length |
| `human_intervention_mode` | `interactive` | Human intervention mode |
| `human_intervention_timeout` | `300` | Approval timeout |
| `checkpoint_mode` | `auto` | Checkpoint mode |
| `required_capabilities` | `[]` | Capability requirements |

## Security

- The REST layer sanitizes `ShotConfig`, restricting external modification of sensitive configuration.
- `callback_url` is validated against SSRF; only safe targets are allowed.
- API keys support `${ENV_VAR}` references, avoiding plaintext secrets in configuration.
- Approval endpoints use `intervention_id` to prevent a stale response from overwriting a newer intervention.

## Notes and Recommendations

- `penshot.plan()` always takes the rule path (`enable_llm=False`) and needs no key; errors are raised as exceptions such as `ContractValidationError`, `CapabilityNegotiationError`, and `ValueError`.
- Under NeoTask, changing concurrency at runtime with `set_max_concurrent()` raises `NotImplementedError`; set concurrency at construction time.
- The REST `config` is sanitized by the server and `callback_url` goes through SSRF validation; do not try to modify infrastructure fields such as the checkpoint directory via `config`.
- The approval endpoints use `intervention_id` to prevent stale responses from overriding a new intervention and return 409 on mismatch; missing tasks return 404 and invalid parameters return 400.
- `get_task_result` returns `None` while a task is unfinished; use `wait_for_result` or `wait_for_result_async` when you need to block.

## Related documentation

- [Shared Contracts](../core-design/contracts.md)
- [Command Line](./cli.md)
- [Async Tasks (NeoTask)](./neotask.md)
- [MCP Service](./mcp.md)
- [Plugin Development](./plugins.md)
- [Docker Deployment](../getting-started/docker.md)
