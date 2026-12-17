---
title: "Runtime Assembly"
sidebar_label: "Runtime Assembly"
description: "How CommunityRuntime resolves ports, negotiates capabilities, selects an engine, and hands off to CommunityEngine to build Stage objects."
keywords: ["CommunityRuntime","port","capability negotiation","StageFactory","ExecutionPort","assembly"]
sidebar_position: 6
---

`CommunityRuntime` is the composition root of the community edition. It assembles call parameters, port implementations, plugins, and executors into a single executable planning use case.

## Use Cases

- When you need to understand how ports, capabilities, and engines are assembled into one executable planning run, see the `CommunityRuntime` assembly flow.
- When replacing port implementations in tests or private deployments, use explicit injection.
- When declaring capability requirements in a request and auditing the final provider, use capability negotiation and `capability_resolution`.
- When choosing between LangGraph and Native or injecting a custom executor, see engine selection and executors.

## Assembly Flow

<div class="mermaid">flowchart TB
    A[Call penshot.plan] --&gt; B[Resolve planning_engine port]
    B --&gt; C[Construct CommunityRuntime]
    C --&gt; D[Resolve knowledge / memory / cache / model_adapter]
    C --&gt; E[Capability negotiation]
    C --&gt; F[Select PlanningEngine]
    F --&gt; G[CreateShotPlan]
    G --&gt; H[Execute via ExecutionPort]
    H --&gt; I[LangGraph or Native]
    I --&gt; J[CommunityEngine builds Stage]</div>

## Port Resolution Priority

Every port follows the same rule:

```text
explicit injection > provided by PluginRegistry > community default implementation
```

| Port | Default Implementation | Purpose |
| --- | --- | --- |
| `knowledge` | `EmptyKnowledge` | Knowledge retrieval and script knowledge base |
| `memory` | `NoOpMemory` | Short-term/long-term memory |
| `cache` | `InMemoryCache` | Cache for LLM calls and computation results |
| `model_adapter` | `DefaultModelAdapter` | Model capabilities and prompt adaptation |
| `planning_engine` | None (selected by `pipeline`) | Replace the entire planning pipeline |
| `workflow_factory` | `MultiAgentPipeline` | Asynchronous task workflow |
| `human_decision` | `NeoTaskHumanDecisionPort` | Human approval protocol |
| `stage_factory` | None | Wrap or replace built-in Stage objects |
| `checkpoint_store` | Built-in SQLite/memory | Checkpoint storage |
| `observability_exporter` | None | Export observability data |

Explicit injection suits testing and private deployments; plugin provisioning suits reusable extensions; the default implementations keep a minimal installation runnable.

## Capability Negotiation

Callers can declare capability requirements in the request:

```python
film_plan = penshot.plan(
    script,
    required_capabilities=["script.parse.basic", "quality.audit.basic@1.0"],
)
```

Negotiation rules:

- Priority: plugin-provided > community base implementation.
- A `capability_id` without a version means any version; `@version` means an exact match.
- Missing capabilities fail during runtime construction, avoiding an error halfway through execution.
- Negotiation results are available through `runtime.capability_resolution`.

Community base capabilities:

| Capability ID | Version | Corresponding Stage |
| --- | --- | --- |
| `script.parse.basic` | 1.0 | Script parsing |
| `story.analyze.basic` | 1.0 | Storyboard planning |
| `storyboard.generate.basic` | 1.0 | Fragment splitting |
| `prompt.optimize.basic` | 1.0 | Prompt conversion |
| `quality.audit.basic` | 1.0 | Quality review |
| `continuity.check.basic` | 1.0 | Continuity checks |

## Engine Selection

`CommunityRuntime.plan` accepts `pipeline`:

| Value | Behavior |
| --- | --- |
| `auto` | Uses Native when `scene_range` or `continuity_context` is present; otherwise LangGraph |
| `langgraph` | Forces LangGraph |
| `native` | Forces Native |

The `engine` parameter has the highest priority: when a `PlanningEngine` is passed explicitly, the default selection is skipped entirely.

## Executors

`CreateShotPlan` is responsible for calling `PlanningEngine.plan()` and controls where execution happens through `ExecutionPort`:

- `InlineExecutionAdapter`: the default, executing in the current thread/event loop.
- Custom executors: execution can be dispatched to a thread pool, a process pool, or a remote runtime.

An executor only concerns itself with "where execution happens" and does not change planning logic.

## Stage Assembly

`CommunityEngine` is responsible for constructing the built-in business Stage objects:

| Stage | Required Methods |
| --- | --- |
| `script_parser` | `process` |
| `shot_segmenter` | `process` |
| `video_splitter` | `process` |
| `prompt_converter` | `process` |
| `quality_auditor` | `qa_process` |
| `continuity_checker` | `check_with_contract`, `check_all_continuity`, `take_snapshot`, `check_style_drift_with_guardian` |
| `continuity_repair_generator` | `generate_repair_params` |
| `style_guardian` | `initialize_style` |
| `asset_generator` | `plan_assets`, `generate_assets` |

When a plugin provides a `stage_factory`:

1. The built-in Stage is constructed first.
2. It is handed to `factory.create(stage, default)` to be wrapped or replaced.
3. The returned object is verified to be non-empty and to have all required methods.
4. The final Stage is returned.

This way plugins do not need to import private agent implementations and cannot break the calling contract.

## Synchronous vs. Asynchronous Assembly

| Item | Synchronous `penshot.plan()` | Asynchronous `PenshotFunction` |
| --- | --- | --- |
| Runtime | `CommunityRuntime` | `TaskFactory` + `MultiAgentPipeline` |
| Task governance | None | NeoTask |
| Human intervention | Not available in Native; supported in LangGraph | Pause/resume plus console/REST approval |
| LLM | Fixed rule path (`enable_llm=False`) | Uses the LLM configuration from `ShotConfig` |
| Return value | `FilmPlan` | `PenshotResult`, containing `film_plan` and compatibility views |

## Code Example: Explicit Port Injection

```python
from penshot import plan
from penshot.engine.ports.cache import InMemoryCache
from penshot.plugins import PluginRegistry

registry = PluginRegistry(granted_permissions={"network.connect"})
runtime_plan = plan(
    "场景一 咖啡馆 清晨\n林然坐在窗边读书。",
    plugin_registry=registry,
    required_capabilities=["script.parse.basic"],
)
```

## Notes and Recommendations

- Port resolution priority is fixed as explicit injection > plugin > community default; explicit injection suits testing and private deployments.
- Capability requirements with `@version` are matched exactly; after the community implementation bumps its version, old `@1.0` requirements will fail, so check them when upgrading dependencies.
- `checkpoint_store` defaults to SQLite and degrades to memory when unavailable; make sure the directory is writable in production.
- Synchronous `penshot.plan()` always takes the rule path (`enable_llm=False`) and needs no key; use a task entry point when you need LLM semantic parsing.
- When a plugin provides `stage_factory`, the built-in Stage is constructed first and then wrapped; the returned object must be non-null and implement all required methods.

## Related Implementation

- Runtime: `engine/community/runtime.py`
- Stage factory: `engine/community/engine.py`
- Port vocabulary: `engine/ports/registry.py`
- Capability negotiation: `engine/ports/capabilities.py`
- Executors: `engine/execution.py`
