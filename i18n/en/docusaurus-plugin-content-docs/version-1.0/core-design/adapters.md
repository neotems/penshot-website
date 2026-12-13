---
title: "Adapter Layer"
sidebar_label: "Adapter Layer"
description: "The responsibilities, request flows, and governance boundaries of the PenShot 1.0 adapters: Python SDK, CLI, REST, MCP, and NeoTask."
keywords: ["adapters","adapter layer","SDK","CLI","REST","MCP","NeoTask","task factory","request sanitization"]
sidebar_position: 10
---

`adapters` converts external protocols into internal invocations and does not carry storyboard business rules. Its core responsibilities are: **parse the request, set the context, choose between synchronous or task execution, and map the return structure**.

## Composition

| Subdirectory | Responsibility |
| --- | --- |
| `adapters/sdk/` | Synchronous facade and task-based client |
| `adapters/cli/` | Command-line entry |
| `adapters/rest/` | FastAPI application, routes, health checks, and request models |
| `adapters/mcp/` | MCP stdio JSON-RPC service |
| `adapters/neotask/` | Task factory, execution adapter, human protocol, and recovery |

## Request flow

<div class="mermaid">flowchart TB
    A[SDK / CLI / REST / MCP] --&gt; B[Parameter parsing and validation]
    B --&gt; C[Request configuration sanitization]
    C --&gt; D{Synchronous?}
    D --&gt;|Yes| E[CommunityRuntime / plan_to_breakdown]
    D --&gt;|No| F[TaskFactory]
    F --&gt; G[NeoTask queue]
    G --&gt; H[MultiAgentPipeline]
    E --&gt; I[FilmPlan]
    H --&gt; J[PenshotResult + compatibility view]</div>

## SDK

| File | Purpose |
| --- | --- |
| `sdk/facade.py` | The `penshot.plan()` synchronous facade |
| `sdk/client.py` | The `PenshotFunction` task-based client |
| `sdk/types.py` | `PenshotResult` and result models |

Behavior:

- The synchronous facade fixes `enable_llm=False` and does not depend on an LLM key.
- The task-based client uses `ShotConfig` and can enable the LLM, the NeoTask queue, and callbacks.
- The SDK does not perform REST-style configuration sanitization, because it is itself a trusted caller.
- The task-based client supports `script_id` reuse, priorities, batches, and cancellation.

## CLI

| Command | Internal behavior |
| --- | --- |
| `breakdown` | Reads arguments or a file, then submits a task or plans synchronously |
| `status` / `result` | Queries a task |
| `cancel` | Cancels a task |
| `batch` | Submits in batches |
| `queue-status` | Queue status |
| `serve` | Starts MCP |
| `serve-rest` | Starts REST |

The CLI constructs the task runtime directly and does not go through HTTP. Argument errors are returned as exit codes, and task errors are output as structured results.

## REST

### Request models

| Model | Key fields |
| --- | --- |
| `ProcessRequest` | `script`, `style`, `config`, `callback_url`, `script_id`, `language`, `asset_manifest` |
| `SyncProcessRequest` | `script`, `script_id`, `language`, `config`, `timeout`, `asset_manifest` |
| `BatchProcessRequest` | `scripts`, `config`, `batch_id`, `language`, `asset_manifests` |
| `ApprovalRequest` | `intervention_id`, `decision` / `response_type`, `asset_edits` |

### Inbound governance

| Governance | Implementation |
| --- | --- |
| Configuration sanitization | `sanitize_shot_config` resets the checkpoint directory and database connection |
| Batch sanitization | `sanitize_batch_config` removes infrastructure fields and validates providers |
| Callback validation | `validate_callback_url` performs SSRF validation |
| Language validation | Only `zh` / `en` are allowed |
| Context | Sets `script_id_ctx` |
| Task recovery | Recovers unfinished tasks from the past 2 hours at startup |

### Route groups

| Group | Paths |
| --- | --- |
| Storyboard | `/storyboard`, `/storyboard/sync`, `/storyboard/batch`, `/storyboard/batch/sync` |
| Batch | `/batch/status/{batch_id}`, `/batch/result/{batch_id}` |
| Task | `/status/{task_id}`, `/result/{task_id}`, `/task/{task_id}`, `/tasks` |
| Approval | `/task/{task_id}/approval`, `/task/{task_id}/approve` |
| Runtime | `/queue/status`, `/stats`, `/pending-tasks`, `/recover-tasks` |
| Base | `/health`, `/config`, `/languages` |

Both the root path `/health` and `/api/v1/health` are available; interactive documentation is at `/docs`.

### Callbacks

- `callback_url` is saved only after passing SSRF validation.
- Completion callbacks use outbound requests from a pinned IP, preserving Host and SNI.
- A callback failure does not change the final task state, but the error is recorded.

## MCP

| File | Purpose |
| --- | --- |
| `mcp/server.py` | stdio JSON-RPC loop and tool dispatch |
| `mcp/__main__.py` | Module entry |

Behavior:

- Only `tools/list` and `tools/call` are handled.
- Logs are written to `stderr` to avoid polluting protocol output.
- `wait=true` bypasses the task queue and goes directly to synchronous planning.
- Tools return the JSON string in `content[0].text`.

See [MCP Service](../integrations/mcp.md) for details.

## NeoTask

| File | Purpose |
| --- | --- |
| `neotask/factory.py` | Constructs the task factory and storage |
| `neotask/adapter.py` | Adapts `MultiAgentPipeline` into tasks |
| `neotask/human.py` | The human pause/resume protocol |
| `neotask/init.py` | Global task factory and startup recovery |

### Storage

| Storage | Description |
| --- | --- |
| SQLite (default) | `data/neotask.db`; recoverable after a process restart |
| Redis | Requires an explicit `storage_type="redis"` and `redis_url` |
| In-memory | Explicitly selected; lost when the process exits |

### Startup recovery

`startup_with_recovery`:

1. Initializes the task factory.
2. Queries unfinished tasks.
3. Recovers tasks from the past 2 hours that are still recoverable.
4. Outputs queue and active task statistics.

### Human protocol

- When the workflow requests a decision, the task enters `waiting`.
- After an approval is submitted, the task is re-queued and resumes from the checkpoint.
- `intervention_id` prevents an old response from overwriting a new intervention.
- After a task is cancelled, approvals fail and no longer wake it.

## Error mapping

| Layer | Error form |
| --- | --- |
| SDK synchronous | Exception |
| SDK task-based | `PenshotResult.success=False` plus `error` |
| REST | HTTP status code plus JSON |
| MCP | JSON-RPC error |
| CLI | Exit code plus text/JSON |

## Boundaries

- The adapter layer does not implement storyboard rules.
- The adapter layer does not modify `FilmPlan` directly; it only performs view mapping.
- The adapter layer does not bypass contract validation.
- Request configuration must go through harness sanitization; external fields cannot be trusted directly.
- New access methods should reuse `CommunityRuntime` or `TaskFactory` first, rather than duplicating execution logic.

## Related implementation

- SDK: `adapters/sdk/`
- CLI: `adapters/cli/`
- REST: `adapters/rest/`
- MCP: `adapters/mcp/`
- NeoTask: `adapters/neotask/`
