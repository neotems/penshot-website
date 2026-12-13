---
title: "Engine Layer"
sidebar_label: "Engine Layer"
description: "The engine port directory, executors, Native pipeline, LangGraph internals, response mapping, and retrieval."
keywords: ["engine","port","ExecutionPort","NativeCommunityPipeline","LangGraph","response mapping","workflow internals"]
sidebar_position: 5
---

`engine` is the implementation layer of "how planning is executed", split into three parts:

| Subdirectory | Responsibility |
| --- | --- |
| `engine/ports` | Frozen protocols, default implementations, and port resolution |
| `engine/execution` | Use case executors and sequential Stage execution |
| `engine/community` | Assembly of the community implementation, Native pipeline, and LangGraph workflow |

For the external view of runtime assembly, see [Runtime Assembly](./runtime.md); this page focuses on the internal structure and component responsibilities.

## Port directory

`PortName` is the **frozen port set** that the community commits to plugins. Unregistered port names are rejected, preventing plugins from depending on internal extension points that are not promised.

| Port | Protocol | Consumer |
| --- | --- | --- |
| `knowledge` | `KnowledgePort` | Runtime, Native, workflow |
| `memory` | `MemoryPort` | Runtime, workflow |
| `cache` | `CachePort` | Runtime, workflow, LLM cache |
| `model_adapter` | `ModelAdapterPort` | Runtime, workflow |
| `planning_engine` | `PlanningEngine` | `sdk.facade.plan` |
| `workflow_factory` | `WorkflowFactoryPort` | NeoTask task factory |
| `human_decision` | `HumanDecisionPort` | NeoTask task factory |
| `stage_factory` | `StageFactoryPort` | `CommunityEngine` |
| `checkpoint_store` | `CheckpointStorePort` | `MultiAgentPipeline` |
| `observability_exporter` | `ObservabilityExporterPort` | `MultiAgentPipeline` |

Each `PortSpec` declares the protocol, the consumers, and the version (`SPI_VERSION="1.0"`). `SPI_DEPRECATIONS` is currently empty; before removing any SPI, a deprecation record must be kept for at least one minor version.

Resolution priority is uniform:

```text
explicit injection > provided by PluginRegistry > community default implementation
```

## Executors

### `CreateShotPlan`

An application-layer use case responsible for:

1. Receiving a `PlanningRequest`.
2. Calling `PlanningEngine.plan()`.
3. Deciding where to execute through `ExecutionPort`.
4. Returning a `FilmPlan`.

It contains no business rules and does not construct agents directly.

### `ExecutionPort`

| Implementation | Behavior |
| --- | --- |
| `InlineExecutionAdapter` | Executes in the current thread/event loop; the default |
| Custom executor | Thread pool, process pool, or a remote runtime |

### `StageRunner`

Executes a list of Stages in order and provides:

- A unified synchronous and asynchronous invocation.
- Propagation of single-stage failures to the orchestrator, which decides whether to retry or repair.
- Non-empty validation of return values, preventing `None` from leaking downstream.

## Native pipeline

`NativeCommunityPipeline` chains only the community core Stages, without depending on LangGraph, a task queue, checkpoints, or artifact persistence.

<div class="mermaid">flowchart LR
    A[create_film_plan] --&gt; B[before enhancement]
    B --&gt; C[Script parsing]
    C --&gt; D[Window slicing]
    D --&gt; E[Write parsing view]
    E --&gt; F[Write character knowledge]
    F --&gt; G[Shot planning]
    G --&gt; H[Fragment splitting]
    H --&gt; I[Prompt conversion]
    I --&gt; J[Write prompt knowledge]
    J --&gt; K[Quality audit]
    K --&gt; L[Continuity check]
    L --&gt; M[Cross-window state merge]
    M --&gt; N[after enhancement]
    N --&gt; O[Return FilmPlan]</div>

Key behaviors:

- The assembly order is controlled by `create_film_plan` and the `upsert_*` projection functions, rather than assembling dictionaries directly.
- `scene_range` slices scenes after parsing and prefixes shot/fragment IDs.
- Knowledge is written to the knowledge port after parsing and prompt generation; failures only raise warnings.
- The continuity check can use `continuity_context` to compute cross-window issues.
- Continuity anchors can be written to the memory port for recall by the next window.
- Plugin `before` enhancements run early in planning, and `after` enhancements run before returning.
- Any Stage returning `None` raises `CommunityPlanningError`.

## LangGraph workflow internals

For the public nodes and decisions, see [Workflow Nodes](./nodes.md). The workflow directory also contains the following supporting components:

| Component | Responsibility |
| --- | --- |
| `workflow_orchestrator.py` | Graph execution, state initialization, event loop, and shutdown |
| `workflow_nodes.py` | The 12 node implementations |
| `workflow_decision.py` | Conditional edges and decision routing |
| `workflow_models.py` | The `MultiAgentPipeline` public facade |
| `workflow_state_types.py` | Workflow state, loop counters, and error state |
| `workflow_memory.py` | Memory wrappers for stage results, statistics, issues, and success patterns |
| `workflow_logger.py` | Structured logging and observability export |
| `workflow_error_handler.py` | Error classification, severity levels, and handling actions |
| `workflow_output_fixer.py` | Restoring legacy views from `FilmPlan` and repairing fragment output |
| `workflow_film_plan.py` | `FilmPlan` assembly, projection, and view conversion |
| `workflow_plugin_host.py` | Plugin discovery, enhancers, and port integration |
| `workflow_checkpointer.py` | SQLite/in-memory checkpoints |

### Error model

`workflow_error_handler` defines:

| Dimension | Values |
| --- | --- |
| Error type | `network`, `timeout`, `rate_limit`, `validation`, `config`, `business`, `unknown` |
| Severity level | `low`, `medium`, `high`, `critical` |
| Handling action | `retry`, `delay_retry`, `repair`, `human`, `abort`, `ignore` |

The error type determines the action, and the severity level determines whether escalation occurs. Configuration errors default to `critical`, and network errors default to `high`.

### Output repair and compatibility views

The job of `workflow_output_fixer` is not to "guess the result" but to:

- Prefer reading the canonical aggregate root from `domain.film_plan`.
- Project `parsed_script`, `shot_sequence`, `fragment_sequence`, `instructions`, and `audit_report` from `FilmPlan`.
- Fall back to the flat fields of legacy checkpoints only when the canonical view is missing.
- Repair fragment indices, statistics, and timelines so that legacy state does not contaminate the new contract.

### Structured logging

`WorkflowLogger` records:

| Type | Events |
| --- | --- |
| `workflow_start` / `workflow_end` | Workflow lifecycle |
| `node_enter` / `node_exit` | Node duration |
| `decision` | Decisions and routing |
| `retry` | Retries and backoff |
| `human_intervention` | Human pause/resume |
| `error` | Errors |
| `performance` / `metric` | Performance and metrics |

Logs can also be written to `ObservabilityExporterPort`; when it is not configured, only local logs are written.

## Response mapping

`engine/community/response.py` converts a `FilmPlan` into a task result:

| Field | Source |
| --- | --- |
| `film_plan` | The simplified contract |
| `script_analysis` | `FilmPlan` projection |
| `shot_sequence` | `FilmPlan` projection |
| `fragment_sequence` | `FilmPlan` projection |
| `instructions` | Compatibility instruction set |
| `audit_report` | Quality report |
| `asset_plan` | Asset plan |
| `continuity_issues` | Continuity issues |

`plan_to_breakdown` is intended for the synchronous path and returns the same keys as asynchronous tasks, so callers do not need to distinguish between two structures.

## Continuity helpers

`engine/community/continuity.py` provides:

- Mapping from severity levels to `FilmPlan` issue levels.
- Continuity score deductions (`ERROR=25`, `WARNING=10`, `INFO=0`).
- Cross-window state merging and gap checks.
- Writing the character/scene anchors of the current round back to `FilmPlan.continuity`.

## Retrieval implementation

`engine/community/retrieval` provides the community default implementations:

- Script knowledge base (JSON).
- Lexical scoring.
- Prompt template recall.
- Short-term memory management.

These implementations are used only when the ports have not been replaced; see [Context and Local Retrieval](../knowledge/context-retrieval.md) for details.

## Failures and boundaries

| Scenario | Behavior |
| --- | --- |
| A Stage returns `None` | Raises `CommunityPlanningError` |
| Empty script | Raises `ValueError` |
| Unregistered port name | Rejected at registration time |
| Plugin port not authorized | Resolution fails and raises a warning |
| Legacy checkpoint fields incompatible | Falls back to the canonical view or rebuilds |
| SQLite unavailable | Checkpoints fall back to memory |

## Related implementation

- Ports: `engine/ports/`
- Executors: `engine/execution/`
- Community implementation: `engine/community/`
- Response mapping: `engine/community/response.py`
