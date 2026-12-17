---
title: "Developer Guide"
sidebar_label: "Developer Guide"
description: "Local development, test layering, contract synchronization, extension workflows, and commit conventions for PenShot 1.0."
keywords: ["developer guide","local development","pytest","ruff","mypy","contract synchronization","contribution"]
sidebar_position: 7
---

This page is for developers who need to modify PenShot source code or add extensions.

## Use Cases

- When you need to set up a local environment and run tests and quality checks.
- When modifying contracts or adding business Stages, ports, or plugins, follow the corresponding change process.
- When you need to comply with commit conventions and documentation sync requirements to keep changes auditable.

## Local Environment

```bash
git clone https://github.com/neopen/story-shot-agent.git
cd story-shot-agent
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
```

Install the extra dependencies when you need to regenerate contract bindings:

```bash
pip install -e ".[dev,codegen]"
```

:::note

`codegen` depends on `datamodel-code-generator` and requires Python `>=3.11`; the runtime code still supports Python `>=3.10`.

:::

## Directory Conventions

```text
src/penshot/
├── core/               领域与契约，不依赖外部框架
│   ├── contracts/      共享契约快照与生成绑定
│   ├── domain/         策略、阶段、任务状态、工作流词表
│   ├── validation/     Schema 与生产语义校验
│   └── constants/      稳定常量
├── engine/
│   ├── ports/          稳定端口与协议
│   └── community/      社区实现与装配
├── agents/             业务智能体
├── providers/          LLM、模型路由、缓存、资产、检索
├── harness/            上下文、人工决策、安全
├── adapters/           SDK、CLI、REST、MCP、NeoTask
└── plugins/            插件 SPI 与注册表
```

For dependency direction, see [Technical Architecture](./architecture.md).

## Test Layering

| Directory | Focus |
| --- | --- |
| `tests/unit` | Pure functions, models, validation, contract snapshots, and utilities |
| `tests/architecture` | Dependency direction, module boundaries, and forbidden reverse dependencies |
| `tests/community` | Community runtime and default port implementations |
| `tests/planner` | Planning strategies and window behavior |
| `tests/workflow` | Nodes, decisions, checkpoints, and human intervention |
| `tests/api` | REST routes, request validation, and approval endpoints |
| `tests/task` | Task queues, batches, and recovery |
| `tests/spi` | Plugin manifests, permissions, ports, and enhancers |

Common commands:

```bash
pytest                          # 全量
pytest tests/workflow -q        # 单个目录
pytest -k "checkpoint" -q       # 按关键字
pytest --cov=penshot            # 覆盖率
```

The current coverage baseline is about 69%, and the gate is 65%.

## Code Quality

```bash
python -m ruff check .
python -m ruff format --check .
python -m mypy src
```

Project conventions:

- Line width is 88, and `ruff format` is the source of truth.
- Business code may use `except Exception` for fault tolerance; the related rules are already ignored in `pyproject.toml`.
- Broad exception catching in the integration and workflow layers is intentional; do not remove it for the sake of "tidiness".
- New public functions must have type annotations; internal implementations should stay concise.

## Modifying Contracts

Contract changes must be performed in order:

1. Modify the snapshot under `core/contracts/shared/snapshots/`.
2. Run the generation tool:

```bash
python tools/sync_contracts.py
```

3. Check the generated `core/contracts/shared/generated.py`.
4. Add or update contract tests in `tests/unit`.
5. Update the field descriptions and examples in the documentation.

:::warning

Do not edit generated files by hand. Contract tests fail when a generated file and its snapshot are out of sync.

:::

## Adding a Business Stage

1. Implement the class under `agents/`, satisfying the methods declared in `STAGE_SPECS`.
2. Add a constructor method in `CommunityEngine`.
3. If a plugin needs to replace it, make sure it is wrapped through `stage_factory` rather than modifying the caller directly.
4. Add unit tests and a minimal contract test.
5. Update the [Workflow Nodes](../core-design/nodes.md) documentation.

## Adding a Port

1. Define the `Protocol` and default implementation in `engine/ports/`.
2. Register the port name in `PortName`.
3. Resolve it in `CommunityRuntime` following "explicit > plugin > default".
4. Add tests for the default implementation to confirm it runs without external dependencies.
5. Update the [Runtime Assembly](../core-design/runtime.md) documentation.

## Adding a Plugin

Prefer completing work through a plugin rather than modifying the core:

- Declare the manifest, capabilities, and permissions.
- Provide capabilities through `capabilities()`, enhance `FilmPlan` through `enhancers()`, and provide ports through `ports()`.
- Distribute through the entry point `penshot.plugins`.

See [Plugin Development](../integrations/plugins.md) for details.

## Debugging Tips

| Problem | How to Investigate |
| --- | --- |
| The workflow is stuck | Check the `human_intervention` logs and the approval endpoints |
| Repeated retries | Check the node loop counters and stage retry counters |
| Contract validation fails | Use `validate_film_plan` to print all error paths |
| Output is missing fields | Check `extra=forbid` and whether the generated bindings are in sync |
| REST fails to start | Confirm that `penshot[rest]` and NeoTask are installed |
| A task cannot be recovered | Check the SQLite path, permissions, and task TTL |

Common log fields:

- `task_id` / `script_id`
- `node_name` / `decision`
- `retry_count` / `max_retries`
- `workflow_start` / `workflow_end`

## Documentation and Commits

- Documentation lives in the website repository `penshot-website`, and the version snapshot is `versioned_docs/version-1.0`.
- The site uses CommonMark, so Mermaid diagrams must be written as raw HTML `<div class="mermaid">…</div>`; `mermaid` code fences are rendered as ordinary code blocks.
- Commit by feature, and use Conventional Commits for commit messages.
- Any contract, behavior, or interface change must be accompanied by documentation and changelog updates.
- Before committing, at minimum run `ruff check`, `ruff format --check`, and the relevant tests.

## Notes and Recommendations

- `codegen` depends on `datamodel-code-generator`, which requires Python `>=3.11`, while runtime code still supports `>=3.10`; install the matching extra as needed.
- Contract changes must follow "snapshot → `tools/sync_contracts.py` → generated bindings → contract tests → docs"; do not edit generated files by hand.
- Broad exception catching in the adapter and workflow layers is intentional; do not remove it for the sake of tidiness. Business code may use `except Exception` for fault tolerance.
- Before committing, run at least `ruff check`, `ruff format --check`, and the relevant tests; the coverage gate is 65%.
- Mermaid diagrams in docs must be written as raw HTML `<div class="mermaid">…</div>`; contract, behavior, or interface changes must update docs and the changelog together.

## Related Documentation

- [Technical Architecture](./architecture.md)
- [Shared Contracts](./contracts.md)
- [Workflow Nodes](./nodes.md)
- [Plugin Development](../integrations/plugins.md)
