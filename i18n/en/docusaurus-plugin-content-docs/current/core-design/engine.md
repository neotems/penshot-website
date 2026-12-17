---
title: "Engine Layer"
sidebar_label: "Engine Layer"
description: "The three parts of engine: port catalog, executors, and the Native pipeline, plus workflow support components and failure boundaries."
keywords: ["engine","ports","ExecutionPort","NativeCommunityPipeline","LangGraph","response mapping"]
sidebar_position: 5
---

`engine` answers "how planning is executed", in three parts:

| Subdirectory | Responsibility |
| --- | --- |
| `engine/ports` | Frozen protocols, default implementations, and port resolution |
| `engine/execution` | Use-case executors and sequential stage execution |
| `engine/community` | Community assembly, Native pipeline, and the LangGraph workflow |

For the external view see [Runtime Assembly](./runtime.md); for node semantics see [Workflow Nodes](./nodes.md).

## Use Cases

- When you need to know which ports plugins may use, inspect the `PortName` frozen port catalog.
- When executing one planning use case synchronously, `CreateShotPlan` calls `PlanningEngine.plan()` and runs it via `ExecutionPort`.
- When you need sequential execution without LangGraph, use `NativeCommunityPipeline`.
- When you need to know where task result fields come from, see how response mapping converts `FilmPlan` into task results.

## Port Catalog

`PortName` is the **frozen port set** the community promises to plugins; unregistered names are rejected.

| Port | Protocol | Consumers |
| --- | --- | --- |
| `knowledge` | `KnowledgePort` | Runtime, Native, workflow |
| `memory` | `MemoryPort` | Runtime, workflow |
| `cache` | `CachePort` | Runtime, workflow, LLM cache |
| `model_adapter` | `ModelAdapterPort` | Runtime, workflow |
| `planning_engine` | `PlanningEngine` | `sdk.facade.plan` |
| `workflow_factory` / `human_decision` | Dedicated ports | NeoTask task factory |
| `stage_factory` | `StageFactoryPort` | `CommunityEngine` |
| `checkpoint_store` / `observability_exporter` | Dedicated ports | `MultiAgentPipeline` |

Each `PortSpec` declares protocol, consumers, and version (`SPI_VERSION="1.0"`). Resolution order is always **explicit > plugin > community default**.

## Executors

| Component | Role |
| --- | --- |
| `CreateShotPlan` | Takes a `PlanningRequest`, calls `PlanningEngine.plan()`, runs through `ExecutionPort`, returns `FilmPlan` |
| `InlineExecutionAdapter` | Default executor, runs in the current thread or event loop |
| `StageRunner` | Runs stages in order with a unified sync/async call and surfaces failures |

Executors hold no business rules and never construct agents.

## Native Pipeline

`NativeCommunityPipeline` chains only community core stages; it needs no LangGraph, task queue, checkpoint, or artifact persistence.

<div class="mermaid">flowchart LR
    A[before enhancers] --&gt; B[script parsing] --&gt; C[window slicing] --&gt; D[shot planning] --&gt; E[fragment split] --&gt; F[prompt conversion] --&gt; G[quality audit] --&gt; H[continuity check] --&gt; I[cross-window merge] --&gt; J[after enhancers]</div>

- `scene_range` slices scenes after parsing and prefixes shot and fragment IDs.
- Parsing and prompt results are written to the knowledge port; failures only warn.
- Continuity may read `continuity_context` and write anchors back to the memory port.
- Any stage returning `None` raises `CommunityPlanningError`.

## Workflow Support Components

| Component | Role |
| --- | --- |
| `workflow_orchestrator` / `workflow_nodes` / `workflow_decision` | Graph execution, 12 nodes, conditional edges |
| `workflow_state_types` / `workflow_memory` | State, loop counters, stage memory |
| `workflow_error_handler` | Error classification, severity, and actions |
| `workflow_output_fixer` / `workflow_film_plan` | `FilmPlan` assembly, projections, compatibility repair |
| `workflow_checkpointer` / `workflow_plugin_host` / `workflow_logger` | Checkpoints, plugin wiring, structured logs |

### Error Model

| Dimension | Values |
| --- | --- |
| Error type | `network`, `timeout`, `rate_limit`, `validation`, `config`, `business`, `unknown` |
| Severity | `low`, `medium`, `high`, `critical` |
| Action | `retry`, `delay_retry`, `repair`, `human`, `abort`, `ignore` |

Type chooses the action, severity decides escalation; config errors default to `critical`, network errors to `high`.

### Output Repair

`workflow_output_fixer` reads the canonical aggregate `domain.film_plan` first and projects `parsed_script`, `shot_sequence`, `fragment_sequence`, `instructions`, and `audit_report`. Only when that view is missing does it fall back to flat legacy checkpoint fields, fixing fragment indices and the timeline.

## Response Mapping

`engine/community/response.py` converts a `FilmPlan` into a task result: `film_plan`, `script_analysis`, `shot_sequence`, `fragment_sequence`, `instructions`, `audit_report`, `asset_plan`, `continuity_issues`. `plan_to_breakdown` serves the sync path and returns the same keys as async tasks.

## Failures and Boundaries

| Case | Behavior |
| --- | --- |
| Stage returns `None` | Raises `CommunityPlanningError` |
| Empty script | Raises `ValueError` |
| Unregistered port / unauthorized plugin port | Rejected at registration or resolution |
| Incompatible legacy checkpoint fields | Falls back to the canonical view or rebuilds |
| SQLite unavailable | Checkpoints degrade to memory |

## Notes and Recommendations

- A Stage returning `None` raises `CommunityPlanningError`, and an empty script raises `ValueError`; check for non-empty input before calling.
- Port names must be registered in `PortName` first; unregistered port names or unauthorized plugin ports are rejected at registration / resolution time.
- The Native pipeline has no node-level rollback or checkpoints; use LangGraph when audit or recovery is needed.
- Output fixing reads the canonical aggregate root `domain.film_plan` first and only falls back to old checkpoint fields when it is missing; do not depend on legacy flat fields.
- When SQLite is unavailable, checkpoints degrade to memory and cannot be recovered after a process restart; ensure the `data` directory is writable in production.
