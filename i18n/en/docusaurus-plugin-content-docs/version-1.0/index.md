---
title: "Documentation Overview"
sidebar_label: "Documentation Overview"
description: "Entry point for the PenShot 1.0 documentation: from quick start to architecture, contracts, plugins, and multi-client integration."
keywords: ["PenShot documentation","1.0","FilmPlan","LangGraph","plugin SPI","quick start"]
slug: /
sidebar_position: 0
---

PenShot (`story-shot-agent`) is a **verifiable storyboard planning engine** for short screenplays. It converts a screenplay into a unified `FilmPlan` contract containing shots, fragments, prompts, asset plans, model routing, quality reports, and continuity results, for consumption by downstream video generation, asset production, and editing tools.

The current documentation baseline is **v1.x (1.0.0)**. Compared with 0.x, 1.0 reorganizes the package structure, moves the default orchestration to LangGraph, and adds shared contract snapshots, a plugin SPI, capability negotiation, window planning, and NeoTask task governance, while removing long-term memory, RAG, and built-in video generation from the Community edition.

:::note

- Latest version path: `/docs/latest/`
- Pinned version path: `/docs/v1.0/`
- Historical version: `/docs/v0.4.9/`

Version upgrades only require adjusting `versions.json`; external links and navigation do not need to be updated accordingly.

:::

## First steps

| Goal | Document |
| --- | --- |
| Understand the positioning, capabilities, and boundaries of 1.0 | [Project overview](./getting-started/overview.md) |
| Complete the installation and run your first planning pass | [Quick start](./getting-started/quick-start.md) |
| See what the output actually looks like | [End-to-end example](./getting-started/end-to-end.md) |
| Decide between SDK, CLI, REST, and MCP | [Choosing an entry point](./getting-started/entry-guide.md) |
| Start the REST service with a container | [Docker deployment](./getting-started/docker.md) |
| Look up an unfamiliar term | [Glossary](./getting-started/glossary.md) |
| Review the 1.0 changes and versioning policy | [Changelog](./getting-started/changelog.md) |

## Core design

- [Architecture](./core-design/architecture.md): layering, directory responsibilities, dual orchestration, and dependency direction
- [Shared contract](./core-design/contracts.md): `FilmPlan` structure, schema validation, and production semantic validation
- [Domain models and vocabulary](./core-design/domain.md): planning policy, stages, task states, and workflow vocabulary
- [Capabilities and negotiation](./core-design/capabilities.md): capability declarations, version matching, and plugin priority
- [Runtime assembly](./core-design/runtime.md): `CommunityRuntime`, port resolution, and capability negotiation
- [Engine layer](./core-design/engine.md): port catalog, executors, Native pipeline, and workflow internals
- [Agent layer](./core-design/agents.md): six agents with LLM/rule implementations and fallbacks
- [Provider layer](./core-design/providers.md): LLM factory, cache, image generation, model adapter, and assets
- [Execution harness](./core-design/harness.md): context, human decisions, config sanitization, and SSRF protection
- [Plugin runtime](./core-design/plugin-runtime.md): registration, permissions, capabilities, enhancement, and port resolution
- [Adapter layer](./core-design/adapters.md): internals of SDK, CLI, REST, MCP, and NeoTask
- [Utilities and logging](./core-design/utilities.md): environment loading, paths, object conversion, hashing, and logging
- [Workflow nodes](./core-design/nodes.md): 12 graph nodes, conditional edges, rollback, and loop guards
- [Consistency and quality](./core-design/consistency.md): quality gates, continuity checks, and repair loops
- [Checkpoints and recovery](./core-design/checkpoint.md): SQLite/in-memory checkpoints and recovery boundaries
- [Developer guide](./core-design/dev-guide.md): local development, testing, and contract synchronization

## Advanced capabilities

- [Window planning](./advanced/window-planning.md): process long screenplays in segments by scene index
- [Asset plan and handoff](./advanced/asset-handoff.md): declarative assets, downstream generation, and backfill
- [Model routing](./advanced/model-routing.md): capability registry, rule matching, and prompt adaptation
- [First frame and image-to-video](./advanced/first-frame.md): two-stage generation and first-frame instructions
- [Human intervention and approval](./advanced/human-in-the-loop.md): pause, approval, and resume

## Integrations and interfaces

- [Integration guide](./integrations/integration.md): Python SDK, CLI, REST, and response structures
- [Command line](./integrations/cli.md): commands, options, sync/async modes, and batch files
- [Async tasks](./integrations/neotask.md): queue, priority, batches, approvals, and recovery
- [MCP service](./integrations/mcp.md): 7 MCP tools and client configuration
- [Plugin development](./integrations/plugins.md): manifest, capabilities, ports, and `FilmPlan` enhancement

## Retrieval and memory

- [Context and local retrieval](./knowledge/context-retrieval.md): short-term memory, template recall, and port boundaries

:::tip

If you only want to confirm whether it is usable, read [Quick start](./getting-started/quick-start.md) directly; if you need to judge whether it can be integrated into an existing system, start with [Shared contract](./core-design/contracts.md) and [Integration guide](./integrations/integration.md).

:::
