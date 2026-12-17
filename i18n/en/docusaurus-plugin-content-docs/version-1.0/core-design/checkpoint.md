---
title: "Checkpoints and Recovery"
sidebar_label: "Checkpoints and Recovery"
description: "Storage modes, directory layout, recovery boundaries, and the task-level recovery API for LangGraph checkpoints."
keywords: ["checkpoint","Checkpoint","SQLite","MemorySaver","task recovery","resume"]
sidebar_position: 5
---

Recovery in 1.0 works at two layers:

1. **Workflow checkpoints**: persist LangGraph state so the same task can continue after an interruption.
2. **Task-level recovery**: NeoTask records task state, and after a service restart the task is either requeued or marked as failed.

The two have different responsibilities and cannot replace each other.

## Use Cases

- When the same task needs to resume after a node failure, rely on LangGraph checkpoints to continue from the latest state.
- When unfinished tasks need to be recovered after a service restart, use the task-level recovery endpoints (`pending-tasks` / `recover-tasks`).
- When you need to control checkpoint storage location and retention count, configure `checkpoint_mode`, `checkpoint_dir`, and `max_checkpoints_per_script`.
- When resuming after a human approval pause, checkpoints preserve the approval context.

## Checkpoint Modes

`ShotConfig.checkpoint_mode` supports three values:

| Mode | Behavior |
| --- | --- |
| `auto` (default) | Prefers SQLite; degrades to memory when the directory is not writable or a dependency is missing |
| `sqlite` | Forces an attempt at SQLite; still degrades safely when unavailable |
| `memory` | Uses only `MemorySaver`; state is lost when the process exits |

Degradation conditions:

- `langgraph-checkpoint-sqlite` is not installed.
- The checkpoint directory cannot be created or is not writable.
- Initializing the SQLite connection fails.

Degradation emits a warning and does not block the main flow.

## Directory Layout

The default directory is `data/checkpoints`, and it can be changed with `checkpoint_dir`:

```text
data/checkpoints/
└── <script_id>/
    └── task_<task_id>.db
```

- One SQLite file per task.
- WAL mode is enabled, so `-wal` / `-shm` sidecar files may also appear.
- `thread_id` is fixed to `<script_id>_<task_id>`.

## Configuration

```python
from penshot.config.shot_config import ShotConfig

config = ShotConfig(
    checkpoint_mode="auto",
    checkpoint_dir="data/checkpoints",
    max_checkpoints_per_script=10,
)
```

| Field | Default | Description |
| --- | --- | --- |
| `checkpoint_mode` | `auto` | Storage mode |
| `checkpoint_dir` | `data/checkpoints` | Checkpoint root directory |
| `max_checkpoints_per_script` | `10` | Number of checkpoint files retained per script; `0` means no cleanup |
| `postgres_uri` | `None` | Reserved field; it is cleared in the current version, and PostgreSQL is not supported |

## Lifecycle

<div class="mermaid">sequenceDiagram
    participant P as Workflow
    participant F as CheckpointerFactory
    participant C as WorkflowCheckpointer
    participant S as Saver
    P-&gt;&gt;F: get_or_create(script_id, task_id, config)
    F-&gt;&gt;C: create or reuse
    C-&gt;&gt;C: determine mode and directory
    C-&gt;&gt;S: get_saver()
    P-&gt;&gt;S: graph.invoke(state, config)
    P-&gt;&gt;C: cleanup_old_checkpoints()
    P-&gt;&gt;F: release(script_id, task_id)
    F-&gt;&gt;C: close()</div>

- The same `script_id + task_id` reuses the same instance, preventing duplicate creation under concurrency.
- The instance is released and the connection closed when the task finishes or fails.
- Cleanup skips the current file and all files still in use.

## What Can Be Recovered

| Scenario | Recoverable | Description |
| --- | --- | --- |
| Rerunning after a node error within the same process | Yes | The state graph can continue from the most recent checkpoint |
| The same task continuing after a process crash | Depends on storage | SQLite can recover; memory mode loses state |
| Unfinished tasks re-executing after a service restart | Yes (task level) | NeoTask recovers unfinished tasks |
| Continuing an old checkpoint after changing code or contracts | Not guaranteed | The state structure may be incompatible; rerunning is recommended |
| Resuming after a pause for human approval | Yes | Asynchronous tasks use the pause/resume protocol |

:::warning

Checkpoints store workflow state, not final deliverables. Validation still reruns as needed after recovery. Across version upgrades, old checkpoints may become unusable because state fields change, so in production you should clean up old checkpoints after upgrading.

:::

## Task-level Recovery

The REST API provides task recovery endpoints:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/v1/pending-tasks` | List unfinished tasks |
| `POST /api/v1/recover-tasks` | Recover unfinished tasks |
| `GET /api/v1/tasks` | List tasks with pagination |
| `GET /api/v1/queue/status` | Show queue status |

At service startup, `startup_with_recovery`:

1. Initializes the task factory.
2. Queries unfinished tasks.
3. Recovers tasks from the last 2 hours that are still recoverable.
4. Reports queue and active task statistics.

## Cleanup Policy

- Each script directory retains the 10 most recent checkpoint files by default.
- Files are kept in reverse modification-time order, and older files are deleted.
- WAL and SHM sidecar files are deleted along with them.
- Files belonging to active instances are never deleted.

## Notes and Recommendations

- In production, explicitly use `sqlite`, or verify that `langgraph-checkpoint-sqlite` is installed and the directory is writable under `auto`; otherwise it silently falls back to memory and is lost on process exit.
- Do not treat checkpoints as final deliverables: validation still runs after recovery, and `FilmPlan` remains the source of truth.
- After upgrading versions or changing state structure, clean up old checkpoint files to avoid incompatible restores.
- Set `max_checkpoints_per_script` reasonably and watch disk usage on long-running workloads; checkpoints of active tasks are never deleted.
- `postgres_uri` is reserved and PostgreSQL is not supported in the current version; do not rely on it for persistence.
- To resume across restarts, enable task-level recovery too (`startup_with_recovery` and the recovery endpoints); workflow checkpoints alone cannot re-queue tasks.

## Related Implementation

- Checkpoint management: `engine/community/workflow/workflow_checkpointer.py`
- Configuration fields: `config/shot_config.py`
- Task recovery: `adapters/neotask/init.py`
- Recovery endpoints: `adapters/rest/routes.py`
