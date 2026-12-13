---
title: "Architecture"
sidebar_label: "Architecture"
description: "The layered structure, module responsibilities, dependency direction, request flow, and dual orchestration design of PenShot 1.0."
keywords: ["PenShot architecture","layered architecture","ports and adapters","LangGraph","Native","dependency direction"]
sidebar_position: 1
---

The 1.0 architecture has only two goals: **keep the core planning logic independent of any specific access method**, and **enable extension through ports and plugins rather than by modifying core code**.

## Layered structure

<div class="mermaid">flowchart TB
    subgraph Entry[Access layer adapters]
        SDK[Python SDK]
        CLI[CLI]
        REST[REST]
        MCP[MCP]
        TASK[NeoTask task execution]
    end
    subgraph App[Application layer]
        FACADE[penshot.plan]
        RUNTIME[CommunityRuntime]
        ENGINE[CommunityEngine]
        EXEC[CreateShotPlan / ExecutionPort]
    end
    subgraph Ports[Port layer engine.ports]
        P1[PlanningEngine]
        P2[KnowledgePort]
        P3[MemoryPort]
        P4[CachePort]
        P5[ModelAdapterPort]
        P6[TaskRuntimePort]
        P7[StageFactoryPort]
    end
    subgraph Impl[Implementation layer]
        LG[LangGraph Workflow]
        NATIVE[NativeCommunityPipeline]
        AGENTS[agents]
        PROVIDERS[providers]
        HARNESS[harness]
        PLUGINS[plugins]
    end
    subgraph Core[Domain and contract core]
        CONTRACT[FilmPlan contract]
        DOMAIN[Planning policy / stages / task state]
        VALID[Schema and production semantic validation]
    end
    Entry --&gt; App
    App --&gt; Ports
    Ports --&gt; Impl
    Impl --&gt; Core
    Plugins[plugins SPI] -.-&gt; Ports</div>

## Module responsibilities

| Directory | Responsibility | Typical contents |
| --- | --- | --- |
| `core/` | Domain and contract; depends on no external framework | `FilmPlan` bindings, `PlanningPolicy`, `SceneRange`, `PlanStage`, contract validation |
| `engine/ports/` | Stable ports and protocols | `PlanningEngine`, `KnowledgePort`, `MemoryPort`, `TaskRuntimePort`, `STAGE_SPECS` |
| `engine/community/` | Community port implementations and assembly | `CommunityRuntime`, `CommunityEngine`, LangGraph workflow, Native pipeline |
| `agents/` | Business agents | Screenplay parsing, shot planning, fragment splitting, prompt generation, quality audit, continuity |
| `providers/` | Pluggable capability implementations | LLM clients, model capability registry, model routing, caching, assets, memory, and retrieval |
| `harness/` | Execution governance | Context, human decisions, SSRF and request configuration sanitization, security policies |
| `adapters/` | Access adapters | SDK, CLI, FastAPI routes, MCP stdio, NeoTask task adapter |
| `plugins/` | Extension SPI | Manifest models, registry, capability/enhancement/port declarations, plugin testing utilities |

## Dependency direction

```text
adapters  →  engine.community  →  engine.ports  →  core
                ↓                    ↑
             agents / providers / harness
                ↓
             core.contracts / core.domain
```

Constraints:

- `core` does not import `engine`, `agents`, or `adapters`.
- `engine.ports` depends only on `core`, not on specific implementations.
- `agents` and `providers` may use `core` and port protocols but must not depend on the access layer in reverse.
- `adapters` is responsible for converting external protocols into invocation parameters and does not carry business rules.
- `plugins` depends only on the public API, `core.contracts`, and port declarations, not on private agent implementations.

## The flow of a synchronous planning run

<div class="mermaid">sequenceDiagram
    participant C as Caller
    participant F as penshot.plan
    participant R as CommunityRuntime
    participant E as PlanningEngine
    participant X as CreateShotPlan
    participant P as Orchestration implementation
    C-&gt;&gt;F: script + policy
    F-&gt;&gt;F: Resolve the plugin planning_engine port
    F-&gt;&gt;R: Build the runtime
    R-&gt;&gt;R: Resolve knowledge/memory/cache/model_adapter
    R-&gt;&gt;E: Select the engine by pipeline
    R-&gt;&gt;X: execute(PlanningRequest)
    X-&gt;&gt;E: plan(request)
    E-&gt;&gt;P: LangGraph or Native
    P--&gt;&gt;E: FilmPlan
    E--&gt;&gt;X: FilmPlan
    X--&gt;&gt;C: FilmPlan</div>

`CreateShotPlan` is the application-layer use case; it hands the `PlanningRequest` to `PlanningEngine` and controls the execution mode through `ExecutionPort` (inline execution by default).

## Dual orchestration

### LangGraph (default)

- 12 nodes covering parsing, assets, shots, fragments, prompts, routing, quality, continuity, human, errors, loops, and output.
- Conditional edges decide which stage to roll back to; quality and continuity issues can return to their source stage for repair.
- Supports checkpoints, pause/resume, and human approval.
- Suitable for complete planning scenarios that need auditable loops and recovery.

### Native (fast path)

- Executes in a fixed sequence of stages without building a state graph.
- Suitable for `scene_range` window planning and `continuity_context` cross-round continuity.
- Lower overhead, but without node-level rollback or human pauses.

Selection rules:

| Condition | Default engine |
| --- | --- |
| `pipeline="langgraph"` | LangGraph |
| `pipeline="native"` | Native |
| `pipeline="auto"` with `scene_range` or `continuity_context` | Native |
| `pipeline="auto"` without the above context | LangGraph |

## Two entry paths: synchronous and asynchronous

<div class="mermaid">flowchart LR
    subgraph Sync[Synchronous]
        A[penshot.plan] --&gt; B[CommunityRuntime] --&gt; C[CreateShotPlan] --&gt; D[LangGraph / Native]
    end
    subgraph Async[Asynchronous]
        E[REST / MCP / PenshotFunction] --&gt; F[TaskFactory] --&gt; G[NeoTask TaskPool] --&gt; H[MultiAgentPipeline]
    end
    D --&gt; I[FilmPlan]
    H --&gt; J[FilmPlan + compatibility view]</div>

- The synchronous entry returns `FilmPlan` directly, and errors are raised as exceptions.
- The asynchronous entry returns a `task_id`, which is consumed through status, result, approval, and recovery interfaces.
- Both paths ultimately produce the same contract; the only differences are task governance and the compatibility view.

## Configuration and assembly

- `CommunityRuntime` is responsible for port resolution, with the priority: **explicit injection > plugin-provided > Community default implementation**.
- Knowledge, memory, caching, and model adapters all have default no-op or in-memory implementations; the core installation does not require external storage.
- Capability requirements are negotiated during runtime startup; missing capabilities fail before execution rather than halfway through.
- Plugins are injected through `PluginRegistry`; the core does not reference plugin implementations directly.

## Extension points

| Extension point | Approach | Use case |
| --- | --- | --- |
| Planning engine | Implement `PlanningEngine` and inject it | Replace the entire planning flow |
| Port implementation | Provide `KnowledgePort`, `MemoryPort`, `CachePort`, etc. | Integrate external storage or retrieval |
| Stage | Implement `StageFactoryPort` to wrap a built-in Stage | Replace a single business stage |
| Capabilities | Declare `Capability` | Provide negotiable capabilities to the host |
| `FilmPlan` enhancement | Register `before` / `after` enhancers | Add fields, validation, or downstream adaptation |

See [Plugin development](../integrations/plugins.md) and [Runtime assembly](./runtime.md) for details.
