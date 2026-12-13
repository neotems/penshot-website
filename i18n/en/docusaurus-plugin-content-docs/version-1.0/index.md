---
title: "Documentation"
sidebar_label: "Documentation"
description: "PenShot docs entry: quick start, core design, advanced capabilities, integrations, retrieval and versioning."
keywords: ["PenShot docs","documentation","screenplay storyboard agent","quick start","architecture","API reference"]
slug: /
sidebar_position: 0
---

<p>PenShot (<code>story-shot-agent</code>) turns a screenplay of any length into coherent 5-second AI video storyboard prompts, together with an asset plan and model routing results. This page is the docs entry: <code>/docs/latest/</code> always points to the newest version, while <code>/docs/v1.0/</code> and <code>/docs/v0.4.9/</code> keep a snapshot of each version.</p>

:::note

Current docs baseline: **v1.x** (latest). For older behaviour, switch to **v0.x** in the version menu or open <code>/docs/v0.4.9/</code>.

:::

## First steps

| Goal | Document |
| --- | --- |
| Ship your first storyboard task in 5 minutes | [Quick start](./getting-started/quick-start.md) |
| Run the REST service in a container | [Docker deployment](./getting-started/docker.md) |
| Understand the scope and limits | [Project overview](./getting-started/overview.md) |
| Review changes and migrations per version | [Changelog](./getting-started/changelog.md) |

## Core design

- [Architecture](./core-design/architecture.md): twelve registered nodes, eight-state routing and loop guards
- [Workflow nodes](./core-design/nodes.md): inputs, rules and fallbacks of the eight business nodes
- [Consistency strategy](./core-design/consistency.md): contracts, asset anchors and repair loops
- [Checkpoint and recovery](./core-design/checkpoint.md): current capabilities of state persistence and task recovery
- [Core implementation](./core-design/core-implementation.md): layering, memory and task pool internals
- [Developer guide](./core-design/dev-guide.md): local development, debugging and extension

## Advanced capabilities

- [Asset plan and handoff](./advanced/asset-handoff.md): declarative assets, downstream generation and manifest backfill
- [Model routing](./advanced/model-routing.md): capability registry, routing decisions and per-model prompts
- [First frame and image-to-video](./advanced/first-frame.md): two-stage generation and scene anchoring

## Integrations

- [Integration guide](./integrations/integration.md): Python SDK, REST API and response shapes
- [MCP server](./integrations/mcp.md): seven tool contracts and client configuration

## Retrieval and memory

- [Memory system](./knowledge/memory.md): writes and recall across the three memory layers
- [RAG knowledge base](./knowledge/rag-knowledge-base.md): knowledge base construction and template retrieval

:::tip

Docs expose both version paths and a latest alias: entry points such as `/docs/latest/` always follow the newest version, so you can keep bookmarks and external links across upgrades. Pin a snapshot such as `/docs/v0.4.9/` when you need to reproduce older behaviour.

:::
