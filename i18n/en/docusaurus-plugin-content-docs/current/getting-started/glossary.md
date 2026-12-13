---
title: "Glossary"
sidebar_label: "Glossary"
description: "Quick reference for PenShot 1.0 terms: artifacts, architecture, and execution concepts in one line each."
keywords: ["glossary","FilmPlan","Fragment","Stage","Port","Capability","Checkpoint"]
sidebar_position: 7
---

Only terms that recur across the documentation, one line each. Follow the link for detail.

## Artifacts

| Term | Meaning | Detail |
| --- | --- | --- |
| `FilmPlan` | The single delivery contract: script, shots, fragments, prompts, routing, quality, and continuity | [Shared Contracts](../core-design/contracts.md) |
| Shot | A narrative unit with shot type, camera, and duration | [Workflow Nodes](../core-design/nodes.md) |
| Fragment | The smallest generation unit, cut to the model duration limit; one request per fragment | [Shared Contracts](../core-design/contracts.md) |
| Prompt | Fragment-level positive and negative generation instructions; `target_id` points at the fragment | [Agents](../core-design/agents.md) |
| Asset plan | Declarative anchor specs for characters, scenes, and props; no image calls by default | [Asset Planning & Handoff](../advanced/asset-handoff.md) |
| `QualityReport` | Rule-based gate score, dimension scores, and findings | [Consistency & Quality](../core-design/consistency.md) |
| Continuity | Character, scene, action, style, time, and prop consistency across fragments | [Consistency & Quality](../core-design/consistency.md) |

## Architecture

| Term | Meaning | Detail |
| --- | --- | --- |
| Contract | JSON Schema plus production semantic validation, mandatory before output | [Shared Contracts](../core-design/contracts.md) |
| Stage | A replaceable business execution unit, such as parsing or fragment splitting | [Engine Layer](../core-design/engine.md) |
| Port | A replaceable dependency interface: knowledge, memory, cache, model adapter | [Engine Layer](../core-design/engine.md) |
| Capability | A negotiable feature declaration written as `capability_id@version` | [Capabilities](../core-design/capabilities.md) |
| Plugin | Extension through the SPI for capabilities, ports, and `FilmPlan` enhancers | [Plugin Development](../integrations/plugins.md) |
| Runtime | Resolves ports and negotiates capabilities: explicit > plugin > community default | [Runtime Assembly](../core-design/runtime.md) |

## Execution

| Term | Meaning | Detail |
| --- | --- | --- |
| `pipeline` | Orchestration choice: `langgraph`, `native`, or `auto` | [Architecture](../core-design/architecture.md) |
| LangGraph | Default orchestration: a 12-node state graph with rollback and human pauses | [Workflow Nodes](../core-design/nodes.md) |
| Native | Sequential pipeline with low overhead for windows and cross-round continuity | [Architecture](../core-design/architecture.md) |
| Decision state | Node results such as `SUCCESS`, `VALID`, `NEEDS_REPAIR`, `NEEDS_HUMAN` | [Workflow Nodes](../core-design/nodes.md) |
| Checkpoint | Persisted snapshot that allows a workflow to resume after interruption | [Checkpoints](../core-design/checkpoint.md) |
| Window planning | Processing long scripts in chunks via `scene_range` | [Window Planning](../advanced/window-planning.md) |
| Human-in-the-loop | Pause for approval, then continue, retry, repair, or abort | [Human-in-the-Loop](../advanced/human-in-the-loop.md) |
| NeoTask | Async task runtime for queues, concurrency, batches, and recovery | [Async Tasks](../integrations/neotask.md) |

## Next Steps

- Run it first: [Quick Start](./quick-start.md)
- See the output: [End-to-End Example](./end-to-end.md)
- Pick an entry point: [Choosing an Entry Point](./entry-guide.md)
