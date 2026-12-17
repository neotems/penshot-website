---
title: "Plugin Development"
sidebar_label: "Plugin Development"
description: "The PenShot 1.0 plugin SPI: manifest, capabilities, permissions, FilmPlan enhancement, port providers and testing utilities."
keywords: ["plugins","Plugin SPI","PluginManifest","Capability","FilmPlan enhancement","PortProvider","entry point"]
sidebar_position: 3
---

Plugins are the main extension mechanism in 1.0. The goal: **provide capabilities, replace ports, enhance `FilmPlan` or wrap Stages without modifying core code.**

## Use Cases

- When you need to provide capabilities, replace ports, enhance `FilmPlan`, or wrap Stages without editing core code, write a plugin.
- When you need to validate or supplement the contract before delivery (such as style consistency), use an `after`-phase enhancer.
- When you need custom knowledge, memory, cache, or model adapter implementations, use a port provider.

## What plugins can do

| Extension point | Purpose |
| --- | --- |
| Capability | Provide named, negotiable capabilities to the host |
| `FilmPlan` enhancement | Modify or validate the contract in the `before` / `after` phase |
| Port provider | Provide implementations such as `knowledge`, `memory`, `cache` and `model_adapter` |
| Stage factory | Wrap or replace built-in business Stages |
| Lifecycle | `startup` / `shutdown` to establish and release resources |

Plugins cannot access the workflow, the task manager or the checkpointer directly. Runtime services are injected through `PluginServices`.

## Manifest

```json
{
  "manifest_version": "1.0",
  "plugin": {
    "plugin_id": "com.example.style-guard",
    "plugin_version": "1.0.0",
    "edition": "third-party",
    "name": "Style Guard",
    "description": "在输出前校验风格一致性",
    "capabilities": [
      {
        "capability_id": "style.guard.enhanced",
        "version": "1.0"
      }
    ]
  },
  "entrypoint": "style_guard.plugin:StyleGuardPlugin",
  "compatibility": {
    "api_version": "~1.0",
    "penshot_version": ">=1.0,<2.0",
    "python_version": ">=3.10"
  },
  "permissions": ["workflow.extend"],
  "dependencies": [],
  "configuration": {
    "strict": true
  },
  "license": "Apache-2.0"
}
```

Field constraints:

| Field | Constraint |
| --- | --- |
| `plugin.plugin_id` | Starts with a lowercase letter or digit; allows `.`, `_` and `-`; at most 128 characters |
| `plugin.plugin_version` | Semantic version |
| `plugin.edition` | `community` / `professional` / `third-party` |
| `capability_id` | Starts with a lowercase letter and contains at least one dot, for example `style.guard.enhanced` |
| `compatibility.api_version` | Compatible with the host SPI version, currently `1.0` |
| `permissions` | Only predefined permissions are allowed |

## Permissions

| Permission | Description |
| --- | --- |
| `model.invoke` | Call an LLM |
| `tool.execute` | Execute tools |
| `filesystem.read` / `filesystem.write` | Read and write files |
| `network.connect` | Access the network |
| `storage.read` / `storage.write` | Read and write storage |
| `memory.read` / `memory.write` | Read and write memory |
| `event.subscribe` | Subscribe to events |
| `workflow.extend` | Enhance the workflow and `FilmPlan` |
| `secret.read` | Read secrets |

Permissions are granted by the host when the `PluginRegistry` is constructed:

```python
registry = PluginRegistry(
    plugins=[StyleGuardPlugin()],
    granted_permissions={"workflow.extend"},
)
```

When a plugin declares a permission that was not granted, the related capability or port call raises `PluginPermissionError`.

## Implementing a plugin

```python
from penshot.plugins import (
    Capability,
    CapabilityRequest,
    FilmPlanEnhancer,
    Plugin,
    PluginContext,
    PluginManifest,
    PluginServices,
)


class StyleGuardPlugin(Plugin):
    manifest = PluginManifest.model_validate({
        "manifest_version": "1.0",
        "plugin": {
            "plugin_id": "com.example.style-guard",
            "plugin_version": "1.0.0",
            "edition": "third-party",
            "capabilities": [
                {"capability_id": "style.guard.enhanced", "version": "1.0"}
            ],
        },
        "entrypoint": "style_guard.plugin:StyleGuardPlugin",
        "permissions": ["workflow.extend"],
    })

    def configure(self, config):
        self.strict = bool(config.get("strict", True))

    def configure_services(self, services: PluginServices):
        self.memory = services.memory

    def startup(self):
        pass

    def shutdown(self):
        pass

    def capabilities(self):
        return (
            Capability(
                capability_id="style.guard.enhanced",
                capability_version="1.0",
                handler=self._guard,
                permissions=frozenset({"workflow.extend"}),
            ),
        )

    def enhancers(self):
        return (
            FilmPlanEnhancer(
                phase="after",
                handler=self._enhance,
                permissions=frozenset({"workflow.extend"}),
            ),
        )

    def ports(self):
        return ()

    def _guard(self, request: CapabilityRequest, context: PluginContext):
        return {"ok": True, "payload_keys": sorted(request.payload)}

    def _enhance(self, film_plan, context: PluginContext):
        if self.strict and film_plan.continuity.score < 80:
            film_plan.status = "NEEDS_MANUAL"
        return film_plan
```

Handlers may be synchronous functions, or they may return awaitable objects.

## `FilmPlan` enhancement

| Phase | Timing | Typical use |
| --- | --- | --- |
| `before` | Early plan assembly, before final validation | Add fields, inject downstream adaptation information |
| `after` | After plan assembly, before delivery | Record metrics, attach read-only annotations |

Rules:

- An enhancer must return a `FilmPlan` or `None`; `None` means no modification.
- Enhancers run on a deep-copied candidate plan; an exception is propagated and aborts the current enhancement.
- The enhanced result still passes through contract validation, and illegal modifications are rejected.
- A failure never leaves partial changes behind; the host manages the revision number.
- Enhancers require the `workflow.extend` permission by default.

## Port providers

```python
from penshot.plugins import PortProvider


def ports(self):
    return (
        PortProvider(
            port_name="knowledge",
            factory=lambda: MyKnowledge(),
            permissions=frozenset({"storage.read"}),
        ),
    )
```

Resolution rules:

- The port name must be a registered `PortName`; otherwise the port is treated as not provided.
- Port versions and permission declarations are validated at registration time.
- Host authorization is validated at assembly time, and then `factory()` is called.
- Plugin ports take precedence over community default implementations.

## Stage factories

When you need to wrap a single business stage, provide a `stage_factory` port:

```python
class MyStageFactory:
    def create(self, stage, default):
        return WrappedStage(stage)
```

Requirements:

- The return value must not be empty.
- Cover all required methods of that Stage (see [Runtime Assembly](../core-design/runtime.md)).
- Exceptions are recorded and the original Stage remains usable.

## Installation and discovery

Distributed through Python entry points:

```toml
[project.entry-points."penshot.plugins"]
style_guard = "style_guard.plugin:StyleGuardPlugin"
```

Host discovery:

```python
from penshot.plugins import discover_plugins

plugins = discover_plugins()
registry = PluginRegistry(plugins, granted_permissions={"workflow.extend"})
```

Plugins that cannot be loaded are skipped and logged as a warning; they do not block other plugins.

## Testing

```python
from penshot.plugins import conformance_errors, validate_plugin

errors = conformance_errors(plugin)
assert errors == []
validate_plugin(plugin)          # Raises PluginConformanceError on failure
```

Recommended tests:

- Manifest schema and permissions.
- Capability IDs and versions.
- Enhancer return types and exception behavior.
- Port factory failure paths when unauthorized.
- State cleanup after duplicate registration and unregistration.

## Compatibility and versions

- `PLUGIN_API_VERSION = "1.0"`.
- `SPI_VERSION` evolves independently of the plugin API version.
- `api_version` uses PEP 440 range expressions, for example `~1.0` and `>=1.0,<2.0`.
- When the host runs from the source tree, `penshot_version` validation is skipped with a warning.

## Limitations

| Limitation | Description |
| --- | --- |
| Cannot read or write internal workflow state | Access is only possible through the context and services |
| Cannot bypass contract validation | Enhanced results still pass schema and semantic validation |
| Cannot start tasks directly | Task governance belongs to the host |
| Cannot change the semantics of core fields | May only supplement or adjust fields that are allowed to change |
| `after` phase failures propagate | The host never keeps partial modifications |

## Notes and Recommendations

- Permissions must be declared in the manifest and granted by the host when constructing `PluginRegistry`; both are required, and unauthorized calls raise `PluginPermissionError`.
- Enhancers receive a deep-copied candidate plan and must return `FilmPlan` or `None`; an exception aborts the enhancement without keeping partial modifications, and the revision number is maintained by the host.
- Enhanced results still pass contract validation; plugins cannot bypass schema or semantic validation, nor change the semantics of core fields.
- Port names must be registered `PortName` values, otherwise they are treated as not provided; `stage_factory` must return a non-null object covering all required methods.
- Plugins that fail to load are skipped with a warning, and discovery performs no permission grants; `api_version` in compatibility uses PEP 440 range expressions.
- Plugins cannot access the workflow, task manager, or checkpointer directly; they can only use services injected through `PluginServices`.

## Related implementation

- Public SPI: `plugins/api/models.py`
- Registry: `plugins/registry/registry.py`
- Discovery: `discover_plugins`
- Testing utilities: `plugins/testing.py`
