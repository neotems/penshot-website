---
title: "Changelog"
sidebar_label: "Changelog"
description: "The main changes in PenShot 1.0.0, the differences from 0.x, and the versioning policy for releases and the contract."
keywords: ["changelog","Changelog","1.0.0","versioning policy","FilmPlan version"]
sidebar_position: 4
---

## 1.0.0 (current)

1.0.0 is a refactor at the architecture and contract level, not a set of features layered on top of 0.x.

### Architecture

- The package structure was reorganized into `core`, `engine`, `agents`, `providers`, `harness`, `adapters`, and `plugins`, with a fixed dependency direction of "entry → application → ports → implementation".
- Synchronous use cases converged into `penshot.plan()` and `CommunityRuntime`; async tasks converged into the NeoTask `TaskFactory`.
- `CommunityEngine` was added as the Stage assembly point; plugins wrap or replace built-in Stages through the `stage_factory` port.
- A port system was added: `PlanningEngine`, `ExecutionPort`, `KnowledgePort`, `MemoryPort`, `CachePort`, `ModelAdapterPort`, `TaskRuntimePort`, `StageFactoryPort`, and others.

### Orchestration

- The default orchestration switched to LangGraph, including 12 nodes and conditional edges, with support for node rollback, quality repair loops, human pause/resume, and checkpoints.
- A Native fast path was added: window planning and cross-round continuity contexts automatically use Native, and `pipeline="native"` can also be set explicitly.
- Three layers of protection were introduced: node-level loops, stage retries, and a global loop.

### Contract

- `FilmPlan` was upgraded to `schema_version: "1.0"`, completing aggregate fields such as `characters`, `scenes`, `assets`, `style_profile`, `story_analysis`, `audio_plan`, `model_route_plan`, `continuity`, `quality_report`, `provenance`, and `extensions`.
- All outputs go through dual JSON Schema and production semantic validation before being returned, rejecting dangling references, timeline inconsistencies, and illegal extension fields.
- Shared contract snapshots are released independently of the repository version, decoupling the structure version from the package version.

### Plugins

- A public plugin SPI was added: manifest, capability declarations, permissions, `FilmPlan` before/after enhancement, and port providers.
- Plugins can be discovered through Python entry points (`penshot.plugins`).
- Stage extension points and a minimal invocation contract were added, so plugins do not need to import private agent implementations.

### Integrations

- The Python SDK added the `penshot.plan()` synchronous facade; `PenshotFunction` keeps its 13 task-style methods.
- REST added endpoints for human approval, pending tasks, task recovery, public configuration, language listing, and queue statistics.
- MCP provides 7 tools; when `wait=true`, it uses the native synchronous path.
- CLI provides `breakdown`, `status`, `result`, `cancel`, `batch`, `queue-status`, `serve`, and `serve-rest`.

### Tasks

- Async tasks are delegated uniformly to NeoTask, with SQLite storage by default and an option to switch to Redis.
- Supports priority, batching, cancellation, TTL, queue statistics, and task recovery after a process restart.

### Capability consolidation

- The Community edition removed long-term memory, RAG, hierarchical retrieval, and built-in video generation.
- It retains short-term working context, local lexical retrieval of the current screenplay, rule-based quality auditing, and basic continuity checks.
- Cross-chunk merging of long screenplays and enhanced continuity capabilities moved to the Pro edition.

### Migration notes

| 0.x usage | 1.0 usage |
| --- | --- |
| Depending directly on `MultiAgentPipeline` | Prefer `penshot.plan()` or `PenshotFunction` |
| Reading `data["instructions"]` as the only result | Use `data["film_plan"]` as the source of truth; `instructions` is only a compatibility view |
| Depending on Chroma / a vector store | The Community edition uses JSON + lexical retrieval; vector capabilities are provided by Pro edition ports |
| Maintaining task queues manually | Use the NeoTask `TaskFactory` |
| Modifying agent source code to extend the flow | Use plugin capabilities, ports, or `stage_factory` |

## 0.x history

0.x documentation is kept at `/docs/v0.4.9/`. The core characteristics of 0.x are: centered on `MultiAgentPipeline`, with built-in three-layer memory and Chroma vector retrieval, and a tighter coupling between the task layer and the workflow layer. 1.0 is no longer compatible with these internal implementations, but retains the common REST/CLI input shapes and the `instructions` compatibility view.

## Versioning policy

| Version | Meaning |
| --- | --- |
| Package version | Maintained by release-please, for example `1.0.0` |
| Documentation version | `/docs/v1.0/` is a pinned snapshot, `/docs/latest/` points to the latest |
| Contract version | `FilmPlan.schema_version`, currently `1.0`, independent of the package version |

Upgrading the package version does not necessarily upgrade the contract version; `schema_version` is raised only when an incompatible structural change occurs.
