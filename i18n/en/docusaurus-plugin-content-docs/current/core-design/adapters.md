---
title: "Adapter Layer"
sidebar_label: "Adapter Layer"
description: "The five transports in adapters, the shared request flow, REST ingress governance, and task boundaries."
keywords: ["adapters","SDK","CLI","REST","MCP","NeoTask","task factory"]
sidebar_position: 10
---

`adapters` converts external protocols into internal calls and holds no storyboard business rules. Its job is always four steps: **parse the request, set context, choose sync or task execution, map the response**.

## Use Cases

- When introducing a new protocol or client, reuse the sync facade or the task factory instead of copying execution logic.
- When exposing storyboard capabilities over REST, rely on ingress governance (config sanitization, SSRF checks, language validation) to protect the service.
- When you need async tasks, human approval, recovery, and queue governance, go through the NeoTask adapter.
- When switching among Python scripts, the CLI, and editor agents, pick the matching transport.

## Composition

| Subdirectory | Responsibility |
| --- | --- |
| `adapters/sdk/` | Sync facade `penshot.plan()` and task client `PenshotFunction` |
| `adapters/cli/` | CLI entry; builds the task runtime directly, no HTTP |
| `adapters/rest/` | FastAPI app, routes, health checks, request models |
| `adapters/mcp/` | MCP stdio JSON-RPC server |
| `adapters/neotask/` | Task factory, execution adapter, human protocol, startup recovery |

## Request Flow

<div class="mermaid">flowchart TB
    A[SDK / CLI / REST / MCP] --&gt; B[parse and validate]
    B --&gt; C[sanitize config]
    C --&gt; D{sync?}
    D --&gt;|yes| E[CommunityRuntime / plan_to_breakdown]
    D --&gt;|no| F[TaskFactory]
    F --&gt; G[NeoTask queue]
    G --&gt; H[MultiAgentPipeline]
    E --&gt; I[FilmPlan]
    H --&gt; J[PenshotResult + compatibility views]</div>

## Entry Behavior

| Entry | Key behavior |
| --- | --- |
| SDK sync | Forces `enable_llm=False`, needs no key; skips config sanitization (trusted caller) |
| SDK task | Uses `ShotConfig`; supports LLM, queues, callbacks, `script_id` reuse, priority, and batches |
| CLI | Argument errors become exit codes; task errors become structured output |
| MCP | Handles only `tools/list` and `tools/call`; logs to `stderr`; `wait=true` bypasses the queue |
| REST | Applies ingress governance, then runs sync or submits a task |

## REST Ingress Governance

| Control | Implementation |
| --- | --- |
| Config sanitization | `sanitize_shot_config` resets checkpoint directories and database connections |
| Batch sanitization | `sanitize_batch_config` strips infrastructure fields and validates providers |
| Callback validation | `validate_callback_url` performs SSRF checks |
| Language validation | Only `zh` / `en` |
| Task recovery | Recovers unfinished tasks from the last 2 hours on startup |

Request models: `ProcessRequest` (async), `SyncProcessRequest` (sync), `BatchProcessRequest` (batch), `ApprovalRequest` (approval).

### Route Groups

| Group | Paths |
| --- | --- |
| Storyboard | `/storyboard`, `/storyboard/sync`, `/storyboard/batch`, `/storyboard/batch/sync` |
| Batch | `/batch/status/{batch_id}`, `/batch/result/{batch_id}` |
| Task | `/status/{task_id}`, `/result/{task_id}`, `/task/{task_id}`, `/tasks` |
| Approval | `/task/{task_id}/approval`, `/task/{task_id}/approve` |
| Runtime | `/queue/status`, `/stats`, `/pending-tasks`, `/recover-tasks` |
| Basic | `/health`, `/config`, `/languages` |

Both `/health` and `/api/v1/health` work, with interactive docs at `/docs`. Callbacks are stored only after SSRF validation, go out through a fixed IP while preserving Host and SNI, and never change the task's final state on failure.

## NeoTask Adapter

| Storage | Notes |
| --- | --- |
| SQLite (default) | `data/neotask.db`, recoverable after a process restart |
| Redis | Requires explicit `storage_type="redis"` and `redis_url` |
| In-memory | Explicit choice; lost on exit |

`startup_with_recovery`: build the factory, query unfinished tasks, recover those from the last 2 hours, then report queue statistics.

Human protocol: the task enters `waiting` when the workflow asks for a decision, and re-queues from the checkpoint after approval. `intervention_id` prevents stale responses from overriding a newer intervention.

## Error Mapping

| Layer | Shape |
| --- | --- |
| SDK sync | Exception |
| SDK task | `PenshotResult.success=False` plus `error` |
| REST | HTTP status plus JSON |
| MCP | JSON-RPC error |
| CLI | Exit code plus text or JSON |

## Boundaries

- No storyboard rules, no direct `FilmPlan` mutation, only view mapping.
- Never bypass contract validation; external config must pass harness sanitization.
- New transports should reuse `CommunityRuntime` or `TaskFactory` instead of copying execution logic.

## Notes and Recommendations

- The synchronous SDK fixes `enable_llm=False` and does no config sanitization, so it is only for trusted callers; expose REST / MCP externally instead.
- Callbacks are saved only after SSRF validation, and callback failures do not change task state; in production, restrict callback targets to trusted addresses.
- Redis task storage is not the default; you must explicitly pass `storage_type="redis"` and `redis_url`, and merely starting a Redis container does not switch storage.
- Error shapes differ across entry points (exceptions, error codes, JSON-RPC error); parse them uniformly via the error mapping table to avoid misjudging success / failure.
- New transports should reuse `CommunityRuntime` or `TaskFactory` rather than bypassing contract validation or copying execution logic.
