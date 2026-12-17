---
title: "Capabilities and Negotiation"
sidebar_label: "Capabilities and Negotiation"
description: "The PenShot 1.0 Capability system: capability declarations, version matching, plugin precedence, negotiation timing, and failure semantics."
keywords: ["capability","Capability","capability negotiation","required_capabilities","CapabilityRequirement","plugin capabilities","Stage"]
sidebar_position: 4
---

A "capability" is a stable commitment between the host and plugins in PenShot: the caller declares "what capability I need", and the runtime resolves "who provides it and which version" before execution actually begins. It is different from ports and Stages — a port describes "which implementation is depended on", a Stage describes "how execution happens", and a capability describes "whether a given feature can be provided".

## Use Cases

- Declare `required_capabilities` in a request so the runtime resolves who provides them and which version before execution.
- When a plugin provides a capability, capability declaration, manifest, and host grant must all be satisfied.
- When you need to audit who was actually used, inspect `runtime.capability_resolution`.
- When aligning capabilities with Stages, refer to the community base capability table and the `STAGE_SPECS` mapping.

## Three concepts

| Concept | Question it answers | Example |
| --- | --- | --- |
| Capability | Can this feature be provided | `script.parse.basic@1.0` |
| Port | Which implementation interface is depended on | `knowledge`, `cache` |
| Stage | Under which contract execution happens | `script_parser.process` |

Capabilities can map to Stages, but a one-to-one mapping is not required; plugins can also provide pure enhancement capabilities that are not bound to a Stage.

## Community base capabilities

| Capability ID | Version | Stage | Description |
| --- | --- | --- | --- |
| `script.parse.basic` | `1.0` | `script_parser` | Script parsing |
| `story.analyze.basic` | `1.0` | `shot_segmenter` | Storyboard planning |
| `storyboard.generate.basic` | `1.0` | `video_splitter` | Video fragment splitting |
| `prompt.optimize.basic` | `1.0` | `prompt_converter` | Prompt conversion |
| `quality.audit.basic` | `1.0` | `quality_auditor` | Rule-based quality audit |
| `continuity.check.basic` | `1.0` | `continuity_checker` | Continuity and consistency checks |

`COMMUNITY_CAPABILITY_IDS` provides a set for quick checks; adding a community capability requires updating the Stage mapping, the capability declaration, and the documentation together.

## Declaration model

### `CapabilitySpec`

| Field | Description |
| --- | --- |
| `capability_id` | Stable ID that starts with a lowercase letter and contains a dot |
| `version` | Capability version |
| `description` | Readable description |
| `stage` | Optional; the associated Stage |

### `CapabilityRequirement`

| Field | Description |
| --- | --- |
| `capability_id` | Capability ID |
| `version` | Optional; empty means any version |

Readable labels:

```text
script.parse.basic
script.parse.basic@1.0
```

Strings, `id@version` labels, and `CapabilityRequirement` objects can be mixed; the runtime normalizes them uniformly.

### `CapabilityResolution`

| Field | Description |
| --- | --- |
| `capability_id` | The matched capability |
| `version` | Actual version |
| `source` | `community` or `plugin` |
| `provider` | `community` or the plugin ID |

Negotiation results are visible through `runtime.capability_resolution`, which makes it easy to audit "who was ultimately used".

## Negotiation rules

<div class="mermaid">flowchart TB
    A[Capability requirements] --&gt; B{Provided by a plugin?}
    B --&gt;|Yes and version matches| C[source=plugin]
    B --&gt;|Yes but version mismatch| D[Continue checking the community]
    B --&gt;|No| D
    D --&gt; E{Provided by the community?}
    E --&gt;|Yes and version matches| F[source=community]
    E --&gt;|Yes but version mismatch| G[incompatible]
    E --&gt;|No| H{Does the plugin provide another version?}
    H --&gt;|Yes| G
    H --&gt;|No| I[missing]
    C --&gt; J[Success]
    F --&gt; J
    G --&gt; K[CapabilityNegotiationError]
    I --&gt; K</div>

Key behaviors:

- Priority is fixed as **plugin-provided > community base implementation**.
- Version matching is **exact string matching**, with no range parsing.
- When no version is specified, any version from the provider is accepted.
- A capability declared more than once is negotiated only once.
- When a plugin version does not match, the negotiation does not fail immediately; it continues with the community implementation.
- Missing and incompatible capabilities are collected separately, and both are listed in the error message.

## Failure semantics

`CapabilityNegotiationError` contains:

| Field | Description |
| --- | --- |
| `missing` | No provider exists at all |
| `incompatible` | A provider exists but the version does not match |

Example error messages:

```text
Missing capability: story.longform.merge@2.0
Incompatible capability version: quality.audit.advanced@2.0 (plugin provides: 1.0)
```

Failure timing:

| Entry point | Timing |
| --- | --- |
| `penshot.plan()` | During runtime construction |
| `TaskFactory.submit()` | Before submission, so the task never enters the queue |
| REST asynchronous | Before the request returns |
| REST synchronous | Before execution |

This ensures that "capability not satisfied" is never exposed halfway through execution.

## Usage

### Synchronous SDK

```python
import penshot

film_plan = penshot.plan(
    script,
    required_capabilities=[
        "script.parse.basic",
        "quality.audit.basic@1.0",
    ],
)
```

### Async tasks

```python
agent = create_penshot_agent()

task_id = agent.breakdown_script_async(
    script,
    required_capabilities=["continuity.check.basic@1.0"],
)
```

### `ShotConfig`

`ShotConfig.required_capabilities` can persist capability requirements:

```python
from penshot.config.shot_config import ShotConfig

config = ShotConfig(required_capabilities=["story.analyze.basic"])
```

If `required_capabilities` is passed explicitly at task submission, it overrides the value in the configuration; otherwise the configured value is used.

## Plugin-provided capabilities

A plugin declares capabilities both in the manifest and at runtime:

```json
{
  "plugin": {
    "plugin_id": "com.example.longform",
    "plugin_version": "1.0.0",
    "edition": "third-party",
    "capabilities": [
      {"capability_id": "story.longform.merge", "version": "2.0"}
    ]
  },
  "permissions": ["workflow.extend"]
}
```

```python
def capabilities(self):
    return (
        Capability(
            capability_id="story.longform.merge",
            capability_version="2.0",
            handler=self._merge,
            permissions=frozenset({"workflow.extend"}),
        ),
    )
```

Requirements:

- Capabilities in the manifest must match runtime `capabilities()`.
- Capability IDs and versions must be unique in the registry.
- The plugin must be granted the corresponding permissions before its capability handlers can be invoked.
- Plugin capabilities are not required to bind to a Stage; use `stage_factory` when execution logic actually needs to be replaced.

## Capabilities and Stages together

<div class="mermaid">flowchart LR
    A[required_capabilities] --&gt; B[Negotiation]
    B --&gt;|plugin| C[Capability handler]
    B --&gt;|community| D[Community Stage]
    C --&gt; E[FilmPlan]
    D --&gt; E</div>

- A capability answers "is it available".
- `stage_factory` answers "how execution is replaced".
- The two can be used independently: declaring capabilities without replacing Stages is valid, and replacing Stages without declaring capabilities is also valid.

## Version strategy

| Scenario | Behavior |
| --- | --- |
| No version specified | Any version is accepted |
| `@1.0` specified | Only the exact `1.0` is accepted |
| The community upgrades to `1.1` | A `@1.0` requirement fails |
| A plugin provides `2.0` | A `@1.0` requirement continues with the community |
| Plugin and community offer the same version | The plugin takes precedence |

If range matching is needed in the future, it should be extended at the port layer rather than parsed by callers themselves.

## Debugging

| Symptom | Troubleshooting |
| --- | --- |
| A missing capability is reported at submission | Check the capability ID spelling and whether the plugin is enabled |
| Version mismatch | Check the "available versions" in the error |
| A plugin capability is not matched | Check registry authorization and the manifest declaration |
| A community capability is not matched | Confirm that the capability is in `COMMUNITY_CAPABILITIES` |
| Need to confirm the final provider | Check `runtime.capability_resolution` |

## Notes and Recommendations

- Capability IDs must start with a lowercase letter and contain a dot; versions are matched as exact strings, so `@1.0` does not match `1.1`.
- Plugin capabilities must match the manifest declaration and the host must grant the corresponding permission in `PluginRegistry`, otherwise the capability handler is never invoked.
- Missing or incompatible capabilities fail before a task enters the queue; handling `CapabilityNegotiationError` at submission time is more reliable.
- Plugin-provided capabilities take precedence over community implementations; verify the version before delegating to a plugin so that an `@1.0` requirement does not unexpectedly fall back to the community implementation.
- Adding a community capability requires updating the Stage mapping, capability declarations, and documentation together; audit who was actually used via `runtime.capability_resolution`.

## Related implementation

- Capability declaration and negotiation: `engine/ports/capabilities.py`
- Stage contract: `engine/ports/stage.py`
- Runtime candidates and negotiation: `engine/community/runtime.py`
- Negotiation before task submission: `adapters/neotask/factory.py`
- Plugin capabilities: `plugins/api/models.py`, `plugins/registry/registry.py`
