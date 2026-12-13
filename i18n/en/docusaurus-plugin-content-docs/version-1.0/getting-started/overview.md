---
title: "Project Overview"
sidebar_label: "Project Overview"
description: "The positioning, core capabilities, dual orchestration modes, output contract, and Community edition capability boundaries of PenShot 1.0."
keywords: ["PenShot","project overview","screenplay storyboard","FilmPlan","LangGraph","dual orchestration","Community edition"]
sidebar_position: 1
---

PenShot (`story-shot-agent`) turns short screenplays into **verifiable, handoff-ready** storyboard plans. The core artifact is `FilmPlan`: a versioned contract containing scenes, characters, shots, fragments, prompts, asset references, model routing, quality reports, and continuity results.

What it solves is not "generating video directly", but the step most prone to error before video generation: **splitting a screenplay into generation units that respect model duration limits and remain consistent across fragments**.

## Key changes in 1.0

| Change | Description |
| --- | --- |
| Default orchestration moved to LangGraph | The full flow uses a 12-node state graph responsible for rollback, quality loops, human intervention, and checkpoints |
| New Native fast path | Window planning and cross-round continuity scenarios use a sequential pipeline to avoid graph orchestration overhead |
| Contract first | Every entry point ultimately returns the same `FilmPlan`, with dual JSON Schema and production semantic validation before output |
| Brand-new package structure | Layered as `core` / `engine` / `agents` / `providers` / `harness` / `adapters` / `plugins` |
| Plugin SPI | Declare capabilities, permissions, ports, and `FilmPlan` before/after enhancement through a manifest |
| Externalized task governance | Queueing, concurrency, batching, cancellation, and recovery are delegated to NeoTask; the core installation no longer hard-depends on a task framework |
| Reduced Community capabilities | Long-term memory, RAG, cross-chunk merging of long screenplays, and similar capabilities moved to the Pro edition |

## What it does

- Parses natural-language screenplays, standard screenplays, or existing storyboard text, identifying scenes, characters, dialogue, and action.
- Plans shots and splits them into fragments of no more than 5 seconds, according to AI video model duration constraints.
- Generates fragment-level positive prompts, negative prompts, and audio intent.
- Generates a declarative asset plan (characters, scenes, props) and model routing results.
- Runs rule-based quality gates and six categories of continuity checks: character, scene, action, style, time, and prop.
- Converges the results into a `FilmPlan` and provides four access paths: SDK, CLI, REST, and MCP.

## What it does not do

| Boundary | Description |
| --- | --- |
| No built-in video generation | Fragment prompts are handed to downstream video models; the Community edition does not call video generation APIs |
| No image generation by default | Assets are output as declarative prompts; static asset anchors are generated only when text-to-image configuration is explicitly enabled |
| No dubbing or lip sync | Only audio intent, timbre, and duration suggestions are output |
| No final-cut editing | Not responsible for stitching, transitions, or subtitle compositing |
| No long-term memory or RAG | The Community edition keeps only short-term context for a single request plus local lexical retrieval |

## Dual orchestration modes

<div class="mermaid">flowchart LR
    A[Call entry] --&gt; B{pipeline}
    B --&gt;|auto without window/cross-round context| C[LangGraph workflow]
    B --&gt;|auto with scene_range / continuity_context| D[Native fast path]
    B --&gt;|langgraph| C
    B --&gt;|native| D
    C --&gt; E[FilmPlan]
    D --&gt; E</div>

- **LangGraph**: the default full orchestration; node-level retries, quality repair loops, human pauses, and checkpoint recovery are all handled by the state graph.
- **Native**: executes in a fixed sequence of stages, suitable for scenarios that need low overhead, such as window planning (`scene_range`) and cross-round continuity (`continuity_context`).
- With `pipeline="auto"`, the pipeline is selected automatically based on the request; you can also specify `langgraph` or `native` explicitly.

## Default planning pipeline

<div class="mermaid">flowchart LR
    A[Normalize screenplay] --&gt; B[Script parsing]
    B --&gt; C[Context building]
    C --&gt; D[Asset anchors]
    D --&gt; E[Shot planning]
    E --&gt; F[Fragment splitting]
    F --&gt; G[Prompt generation]
    G --&gt; H[Model routing]
    H --&gt; I[Quality audit]
    I --&gt; J[Continuity check]
    J --&gt; K[FilmPlan validation]</div>

## Community and Pro edition boundaries

| Capability | Community edition (1.x) | Pro edition |
| --- | --- | --- |
| `FilmPlan` contract and semantic validation | Supported | Reuses the Community contract |
| LangGraph / Native dual orchestration | Supported | Reuses and extends |
| SDK / CLI / REST / MCP | Supported | Reuses |
| Async tasks (NeoTask) | Supported, including queueing, batching, cancellation, and recovery | Reuses and extends scheduling |
| Human approval | Pause / resume + REST approval endpoints | Multiple roles, version validation, concurrent approvals |
| Plugin enhancement | Capabilities, ports, and `FilmPlan` before/after | Private extension packages |
| Short-term context and local retrieval | Supported | Extended to hierarchical memory |
| Long-term memory / RAG | Not supported | Supported |
| Cross-chunk merging of long screenplays | Not supported (scene-based windows are provided) | Supported |
| Sandbox execution | Capability not declared | Provided by the deployment environment |

## Technology stack

- Python `>=3.10`
- LangGraph `>=1.1.4` and `langgraph-checkpoint-sqlite`
- Pydantic 2, JSON Schema, `referencing`
- Optional: FastAPI / Uvicorn (REST), NeoTask (async tasks), Redis (task storage), LangChain Provider (LLM)
- License: Apache-2.0

## Next steps

- Want to run it now: [Quick start](./quick-start.md)
- Want to understand the output fields: [Shared contract](../core-design/contracts.md)
- Want to integrate with an existing system: [Integration guide](../integrations/integration.md)
- Want to extend the flow: [Plugin development](../integrations/plugins.md)
