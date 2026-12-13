---
title: "Architecture"
sidebar_label: "Architecture"
description: "PenShot 1.0 layering, module responsibilities, dependency direction, and the two execution paths."
keywords: ["PenShot architecture","layered architecture","ports and adapters","LangGraph","Native","dependency direction"]
sidebar_position: 1
---

1.0 has two architectural goals: **keep the planning core independent of any transport**, and **extend through ports and plugins instead of editing core code**.

## Layered Structure

<div class="mermaid">flowchart TB
    subgraph Entry[Entry layer adapters]
        SDK[Python SDK]
        CLI[CLI]
        REST[REST]
        MCP[MCP]
        TASK[NeoTask execution]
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
    subgraph Core[Domain and contracts core]
        CONTRACT[FilmPlan contract]
        DOMAIN[Planning policy / stages / task states]
        VALID[Schema and production validation]
    end
    Entry --&gt; App
    App --&gt; Ports
    Ports --&gt; Impl
    Impl --&gt; Core
    Plugins[plugins SPI] -.-&gt; Ports</div>

## Module Responsibilities

| Directory | Responsibility | Typical content |
| --- | --- | --- |
| `core/` | Domain and contracts, framework-free | `FilmPlan` bindings, `PlanningPolicy`, `PlanStage`, contract validation |
| `engine/ports/` | Stable ports and protocols | `PlanningEngine`, `KnowledgePort`, `TaskRuntimePort`, `STAGE_SPECS` |
| `engine/community/` | Community implementations and assembly | `CommunityRuntime`, `CommunityEngine`, LangGraph workflow, Native pipeline |
| `agents/` | Business agents | Parsing, shot planning, fragment splitting, prompts, quality, continuity |
| `providers/` | Pluggable capabilities | LLM client, model capability registry, cache, assets, retrieval |
| `harness/` | Execution governance | Context, human decisions, config sanitization, SSRF protection |
| `adapters/` | Transport adapters | SDK, CLI, FastAPI routes, MCP stdio, NeoTask adapter |
| `plugins/` | Extension SPI | Manifest models, registry, capability/enhancer/port declarations |

## Dependency Direction

```text
adapters  →  engine.community  →  engine.ports  →  core
                ↓                    ↑
             agents / providers / harness
                ↓
             core.contracts / core.domain
```

- `core` never imports `engine`, `agents`, or `adapters`.
- `engine.ports` depends only on `core`, not on implementations.
- `agents` and `providers` must not depend on the entry layer.
- `adapters` only convert protocols, never business rules.
- `plugins` depend only on public APIs, contracts, and port declarations.

## One Synchronous Planning Pass

<div class="mermaid">sequenceDiagram
    participant C as Caller
    participant F as penshot.plan
    participant R as CommunityRuntime
    participant E as PlanningEngine
    participant P as Orchestration
    C-&gt;&gt;F: script + policy
    F-&gt;&gt;R: build runtime
    R-&gt;&gt;R: resolve knowledge/memory/cache/model_adapter
    R-&gt;&gt;E: engine by pipeline
    R-&gt;&gt;E: plan(PlanningRequest)
    E-&gt;&gt;P: LangGraph or Native
    P--&gt;&gt;E: FilmPlan
    E-&gt;&gt;C: FilmPlan</div>

`CreateShotPlan` is the application use case: it receives a `PlanningRequest`, delegates to `PlanningEngine`, and lets `ExecutionPort` decide where to run (inline by default). It holds no business rules.

## Dual Orchestration

| Engine | Traits | When to use |
| --- | --- | --- |
| LangGraph (default) | 12-node state graph with node-level rollback, repair loops, human pauses, and checkpoint recovery | Full planning that needs audit and recovery |
| Native | Fixed stage order, low overhead, no node-level rollback | `scene_range` window planning and `continuity_context` cross-round continuity |

`pipeline` accepts `langgraph`, `native`, or `auto`; `auto` picks Native when window or cross-round context exists, otherwise LangGraph. Node details live in [Workflow Nodes](./nodes.md).

## Two Entry Paths

- Sync: `penshot.plan()` returns `FilmPlan` directly and raises on failure.
- Async: REST, MCP, and `PenshotFunction` return a `task_id`, then expose status, result, approval, and recovery endpoints.

Both paths emit the same contract; only task governance and compatibility views differ.

## Assembly and Extension

- Port resolution order: **explicit injection > plugin > community default**. See [Runtime Assembly](./runtime.md).
- Knowledge, memory, cache, and model adapter all ship with empty or in-memory defaults; the core install needs no external storage.
- Extension points: implement `PlanningEngine`, provide ports, wrap stages through `StageFactoryPort`, declare capabilities, or register `FilmPlan` enhancers. See [Plugin Development](../integrations/plugins.md).
