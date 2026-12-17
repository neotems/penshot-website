---
title: "Choosing an Entry Point"
sidebar_label: "Choosing an Entry Point"
description: "Compare the Python SDK, CLI, REST, MCP, and NeoTask entry points: use cases, return shape, and dependencies."
keywords: ["entry point","Python SDK","CLI","REST","MCP","NeoTask","integration"]
sidebar_position: 4
---

All five entry points run the same planning logic and return the same `FilmPlan`; they differ in **how you call them and what task governance they add**.

## Use Cases

- When unsure whether to use the SDK, CLI, REST, MCP, or NeoTask, pick one via the table and three questions.
- When deciding whether queuing is needed, who the caller is, and whether the LLM is needed, answer the three questions one by one.
- When looking for typical deployment patterns, see the common combinations and anti-patterns.

## Pick One from the Table

| Entry point | Best for | Returns | Extra dependency |
| --- | --- | --- | --- |
| `penshot.plan()` | One-shot planning inside a script, offline or key-free scenarios | `FilmPlan` directly | None |
| `PenshotFunction` | Concurrency, batches, callbacks, cancel and recovery | `task_id`, then status and result | `penshot[task]` |
| CLI | Manual debugging, file batching, CI checks | Terminal output or a file via `-o` | None |
| REST | Cross-language services, decoupled frontends | JSON result or `task_id` | `penshot[rest]` |
| MCP | Editor and agent tool calls | Tool result | `penshot[task]` |

## Three Questions

1. **Do you need a queue?** Blocking one-shot calls can use the SDK or the REST sync endpoint; concurrency, cancel, and recovery need `PenshotFunction` or the REST async endpoint.
2. **Who is calling?** Python code uses the SDK; other languages or frontends use REST; agents and IDEs use MCP; humans use the CLI.
3. **Do you need an LLM?** `penshot.plan()` always runs the rule path and needs no key; use a task entry point with an LLM configured when you want semantic parsing and better prompts.

## Common Combinations

| Scenario | Combination |
| --- | --- |
| Local trial and debugging | CLI with `--sync` |
| Server-side batch storyboards | REST async endpoint plus a NeoTask queue |
| Internal team tooling | SDK `PenshotFunction` with callbacks |
| AI editor plugin | MCP `breakdown_script` tool |
| Long scripts in chunks | Any entry point plus `scene_range` window planning |

## Anti-Patterns

- Calling `penshot.plan()` inside a web request for long scripts: it blocks the worker; use async tasks instead.
- Driving high-concurrency production jobs through the CLI: it targets humans and batch files, with no queue governance.
- Hand-rolling polling for MCP: `get_task_status` and `get_task_result` already cover it.

## Notes and Recommendations

- All five entry points produce the same `FilmPlan`; differences are only in invocation and task governance, so upgrading or migrating entry points requires no downstream parsing changes.
- Use a task entry point with the LLM configured when you need LLM semantic parsing; `penshot.plan()` always takes the rule path and needs no key.
- REST async and `PenshotFunction` provide queue governance; prefer async for long-running / batch tasks instead of blocking synchronously.
- MCP and task entry points require `penshot[task]`, REST requires `penshot[rest]`; install extras according to the entry point.
- Use `scene_range` window planning consistently for long scripts instead of sending the whole script in one call.

## Next Steps

- [Quick Start](./quick-start.md): the smallest runnable example
- [End-to-End Example](./end-to-end.md): what the output looks like
- [CLI](../integrations/cli.md)
- [Async Tasks](../integrations/neotask.md)
- [MCP Server](../integrations/mcp.md)
