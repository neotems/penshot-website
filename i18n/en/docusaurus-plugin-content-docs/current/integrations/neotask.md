---
title: "Async Tasks (NeoTask)"
sidebar_label: "Async Tasks (NeoTask)"
description: "The PenShot 1.0 NeoTask task system: submission, queue, priority, batches, status, results, callbacks, approval, recovery, and storage."
keywords: ["NeoTask","async tasks","TaskFactory","task queue","batch","priority","task recovery","SQLite","Redis"]
sidebar_position: 4
---

PenShot's asynchronous execution is provided by [NeoTask](https://task.helpenx.com/). It handles the queue, concurrency, priority, batches, cancellation, heartbeats, progress, suspension for human approval, and task recovery after a process restart; PenShot is responsible only for a single planning workflow.

## Use Cases

- When you need queuing, concurrency, priorities, batches, cancellation, heartbeats, and progress, use NeoTask async tasks.
- When you need human approval suspension and recovery after a process restart, rely on the task state machine and checkpoints.
- When unfinished tasks must continue after a service restart, use `startup_with_recovery` or the manual recovery methods.
- When multiple instances must share queues and state, switch task storage to Redis.

## Boundaries

| Layer | Responsibility |
| --- | --- |
| `TaskFactory` | Assembles the task executor and the PenShot workflow, and completes capability negotiation before submission |
| `NeoTaskAdapter` | Adapts `MultiAgentPipeline` into NeoTask tasks and bridges progress, results, and approval |
| NeoTask `TaskPool` | Queue, workers, storage, heartbeats, checkpoints, and recovery |

:::info

The task system is an optional dependency. A minimal installation can use the synchronous `penshot.plan()`; install `penshot[task]` when a queue and recovery are required.

:::

## Quick start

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

## Task lifecycle

<div class="mermaid">stateDiagram-v2
    [*] --&gt; pending
    pending --&gt; scheduled: Enqueued
    scheduled --&gt; running: Claimed by a worker
    running --&gt; waiting: Waiting for human approval
    waiting --&gt; scheduled: Approval signal submitted
    running --&gt; success: Completed
    running --&gt; failed: Failed
    scheduled --&gt; cancelled: Cancelled
    running --&gt; cancelled: Cancelled
    waiting --&gt; cancelled: Cancelled
    success --&gt; [*]
    failed --&gt; [*]
    cancelled --&gt; [*]</div>

| State | Meaning |
| --- | --- |
| `pending` | Created but not yet enqueued |
| `scheduled` | Enqueued, waiting for a worker |
| `running` | Executing the workflow |
| `waiting` | Waiting for human approval |
| `success` | Completed successfully |
| `failed` | Execution failed |
| `cancelled` | Cancelled |
| `not_found` | The task does not exist |
| `timeout` | Wait timed out |

## Submission parameters

`TaskFactory.submit()`:

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `script` | str | Required | Script; cannot be empty |
| `script_id` | str | Auto-generated | Reused for the same script; by default `SN` plus a hash prefix |
| `style` | Any | `None` | Video style |
| `config` | `ShotConfig` | Default configuration | Task-level configuration |
| `language` | `ShotLanguage` | `zh` | Output language |
| `priority` | `TaskPriority` | `NORMAL` | Priority |
| `callback` | Callable | `None` | Task object callback |
| `callback_url` | str | `None` | HTTP callback, validated by SSRF protection |
| `asset_manifest` | dict | `None` | Asset backfill manifest |
| `batch_id` | str | `None` | Batch identifier |
| `batch_index` | int | `None` | Batch sequence number |
| `required_capabilities` | list | `None` | Capability requirements, negotiated before submission |

Returns `(script_id, task_id)`. A capability negotiation failure raises an exception immediately, and the task never enters the queue.

### Priority

| Priority | Value | Suitable for |
| --- | --- | --- |
| `CRITICAL` | 0 | Urgent fixes, blocking production issues |
| `HIGH` | 1 | Interactive tasks with a user waiting |
| `NORMAL` | 2 | Default |
| `LOW` | 3 | Offline batches, pre-generation |

## Batches

| Method | Description |
| --- | --- |
| `batch(scripts, ...)` | Executes a batch synchronously and returns a list of results |
| `batch_async(scripts, ...)` | Submits a batch and waits asynchronously |
| `batch_submit(scripts, ...)` | Submits only, returning a `batch_id` and the task list |
| `batch_get_status(batch_id)` | All statuses within the batch |
| `batch_get_results(batch_id)` | All results within the batch |

A batch shares a `batch_id`, and each task carries a `batch_index` to support ordered consumption.

## Status and results

### Status

```python
status = agent.get_task_status(task_id)
```

Returned fields:

| Field | Description |
| --- | --- |
| `task_id` | Task ID |
| `status` | Task status |
| `stage` / `current_stage` | Current stage code |
| `stage_name` | Chinese name of the stage |
| `progress` | 0–100 |
| `stages_progress` | Progress of each stage |
| `error` | Error message |

### Results

```python
result = agent.get_task_result(task_id)
```

`PenshotResult`:

| Field | Description |
| --- | --- |
| `task_id` | Task ID |
| `success` | Whether the run succeeded |
| `status` | Final status |
| `data` | `film_plan`, compatibility views, assets, and warnings |
| `error` | Error message |
| `processing_time_ms` | Processing time |

Returns `None` while the task is incomplete; use `wait_for_result` or `wait_for_result_async` when a blocking wait is required.

## Callbacks

Two kinds of callback:

| Type | Trigger | Description |
| --- | --- | --- |
| `callback` | When the task ends | Receives a `PenshotResult` or `TaskResponse` |
| `callback_url` | When the task ends | HTTP POST, validated by SSRF protection |

A callback failure does not change the final task state, but the error is recorded. HTTP callbacks are pinned to the validated IP while preserving Host and SNI.

## Human approval

When a task enters human intervention:

1. The status is set to `waiting`.
2. The approval context is written to the checkpoint.
3. The decision is submitted through `signal_task(task_id, {"decision": ...})`.
4. The task is re-enqueued and resumes from the checkpoint.

Related interfaces:

| Method | Purpose |
| --- | --- |
| `get_pending_approval(task_id)` | Reads the approval context |
| `signal_task(task_id, payload)` | Submits an approval signal |

:::warning

NeoTask does not support adjusting concurrency dynamically. `set_max_concurrent()` raises `NotImplementedError` in the current implementation; the concurrency level must be fixed when constructing the task factory.

:::

## Cancellation and deletion

| Method | Behavior |
| --- | --- |
| `cancel_task(task_id)` | Cancels a queued, running, or waiting task |
| `delete_task(task_id)` | Deletes the task record and cleans up the workflow |

After cancellation, human approval is no longer woken; deletion cleans up checkpoints and associated resources.

## Recovery

### Startup recovery

`startup_with_recovery`:

1. Initializes the task factory.
2. Queries unfinished tasks.
3. Recovers tasks from the past 2 hours that are still recoverable.
4. Outputs queue and active task statistics.

### Manual recovery

| Method | Purpose |
| --- | --- |
| `recover_pending_tasks(max_age_hours=2)` | Recovers in batches |
| `recover_task(task_id)` | Recovers a single task |

Recovery depends on task storage and checkpoints; in-memory storage cannot be recovered across processes.

## Storage

| Storage | Configuration | Characteristics |
| --- | --- | --- |
| SQLite (default) | `storage_type="sqlite"`, `sqlite_path` | Single-machine persistence; recoverable after a restart |
| Redis | `storage_type="redis"`, `redis_url` | Queue and state shared across instances |
| In-memory | `storage_type="memory"` | Fastest; lost when the process exits |

The default SQLite path is `data/neotask.db`. Redis requires explicit configuration and is not switched to automatically just because a Redis container is running.

## Queue and statistics

`get_queue_status()`:

| Field | Description |
| --- | --- |
| `queue_length` / `queue_waiting` | Number of waiting tasks |
| `active_tasks` | Number of running tasks |
| `max_concurrent` | Maximum concurrency |
| `queue_max_size` | Queue capacity |
| `queue_usage_percent` | Queue usage |

`get_stats()`:

| Field | Description |
| --- | --- |
| `total_submitted` | Cumulative submissions |
| `total_completed` | Cumulative completions |
| `total_failed` | Cumulative failures |
| `total_cancelled` | Cumulative cancellations |
| `peak_queue_size` | Peak queue size |
| `avg_wait_time_ms` | Average wait (fixed at 0 in the current implementation) |
| `queue_status` | Queue status |
| `native` | Raw NeoTask statistics |

## Configuration

`TaskFactory` constructor parameters:

| Parameter | Default | Description |
| --- | --- | --- |
| `max_concurrent` | `10` | Worker concurrency |
| `queue_size` | `1000` | Queue capacity |
| `default_config` | `ShotConfig()` | Default task configuration |
| `default_language` | `zh` | Default language |
| `task_ttl_seconds` | `86400` | Task retention time |
| `storage_type` | `sqlite` | Storage type |
| `sqlite_path` | `data/neotask.db` | SQLite path |
| `redis_url` | `None` | Redis address |
| `plugin_registry` | `None` | Plugin registry |

The internal `TaskPoolConfig` also enables:

| Configuration | Value | Description |
| --- | --- | --- |
| `max_retries` | `1` | Task-level fallback retry; does not replace retries inside the workflow |
| `retry_delay` | `2.0` | Interval between task re-runs |
| `enable_checkpoint` | `True` | Required by the human approval context |
| `enable_heartbeat` | `True` | Heartbeat |
| `enable_reclaimer` | `False` | The task reclaimer is disabled in the community edition |
| `running_persist_delay` | `0` | Running state is persisted immediately |
| `progress_flush_interval` | `0` | Progress is flushed immediately |

## REST mapping

| REST endpoint | Task capability |
| --- | --- |
| `POST /api/v1/storyboard` | Asynchronous submission |
| `POST /api/v1/storyboard/sync` | Submit and wait |
| `POST /api/v1/storyboard/batch` | Batch submission |
| `GET /api/v1/status/{task_id}` | Status |
| `GET /api/v1/result/{task_id}` | Results |
| `DELETE /api/v1/task/{task_id}` | Cancel |
| `GET /api/v1/tasks` | Task list |
| `GET /api/v1/task/{task_id}/approval` | Approval context |
| `POST /api/v1/task/{task_id}/approve` | Submit approval |
| `GET /api/v1/pending-tasks` | Unfinished tasks |
| `POST /api/v1/recover-tasks` | Recovery |
| `GET /api/v1/queue/status` | Queue status |
| `GET /api/v1/stats` | Statistics |

## FAQ

| Symptom | Troubleshooting |
| --- | --- |
| A task stays `scheduled` | Concurrency is saturated or the worker has not started |
| Results are empty | The task is incomplete; check the status first or wait |
| Tasks are lost after a restart | In-memory storage is in use |
| Recovery fails | Check the SQLite path, permissions, and task age |
| Approval submission returns 409 | The `intervention_id` does not match the current intervention |
| Callbacks are not triggered | Check SSRF validation and target reachability |
| Concurrency cannot be adjusted | NeoTask does not support runtime adjustments |

## Notes and Recommendations

- Tasks use SQLite storage by default (`data/neotask.db`); pass `storage_type="redis"` and `redis_url` explicitly for Redis. Memory storage is lost on process exit and cannot recover across processes.
- NeoTask does not support runtime concurrency changes; `set_max_concurrent()` raises `NotImplementedError`, so set concurrency when constructing the task factory.
- Capability negotiation completes before submission; failure raises an exception and the task never enters the queue. Submission returns `(script_id, task_id)`.
- An approval submission returning 409 usually means `intervention_id` does not match the current intervention; callback failures do not change the final task state but are recorded as errors.
- Recovery depends on task storage and checkpoints; `startup_with_recovery` only recovers tasks within 2 hours that are still recoverable, and `enable_reclaimer` is disabled in the community edition.
- The task-level `max_retries=1` is only a fallback retry and does not replace retries inside the workflow.

## Related documentation

- [Integration Guide](./integration.md)
- [CLI](./cli.md)
- [MCP Service](./mcp.md)
- [Checkpoints and Recovery](../core-design/checkpoint.md)
- [Human Intervention and Approval](../advanced/human-in-the-loop.md)
