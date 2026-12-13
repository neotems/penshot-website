---
title: "Plugin Runtime"
sidebar_label: "Plugin Runtime"
description: "Registration, validation, permissions, capability invocation, FilmPlan enhancement, port resolution, and lifecycle of PluginRegistry."
keywords: ["plugin runtime","PluginRegistry","registry","enhancer","port","permissions","lifecycle","FilmPlan"]
sidebar_position: 9
---

For the plugin development guide, see [Plugin Development](../integrations/plugins.md). This page explains from the host perspective how plugins are registered, validated, invoked, and shut down at runtime.

## Composition

| Module | Responsibility |
| --- | --- |
| `plugins/api/models.py` | Public models such as manifests, capabilities, permissions, enhancers, ports, and context |
| `plugins/api/protocols.py` | The `Plugin` protocol and host service protocols |
| `plugins/registry/registry.py` | Registry, validation, invocation, enhancement, and port resolution |
| `plugins/registry/errors.py` | Configuration, permission, lifecycle, capability, and port errors |
| `plugins/registry/discovery.py` | Entry point discovery |
| `plugins/testing.py` | Conformance validation and testing helpers |

`plugins` depends only on the public API, `core.contracts`, and port declarations; it does not import workflow, task, or checkpoint implementations.

## Registration flow

<div class="mermaid">flowchart TB
    A[register plugin] --&gt; B[Validate object shape]
    B --&gt; C[Manifest JSON Schema]
    C --&gt; D[Compatibility validation]
    D --&gt; E{Already registered?}
    E --&gt;|Yes| F[Duplicate registration error]
    E --&gt;|No| G{Enabled?}
    G --&gt;|No| H[Skip]
    G --&gt;|Yes| I[configure]
    I --&gt; J[Inject PluginServices]
    J --&gt; K[Collect capabilities/enhancers/ports]
    K --&gt; L{Conflict?}
    L --&gt;|Yes| M[Roll back and raise error]
    L --&gt;|No| N[Write index]
    N --&gt; O[startup]
    O --&gt;|Failure| P[Roll back registration]
    O --&gt;|Success| Q[Activate]</div>

### Validation order

1. `_validate_plugin_shape`: a `manifest` must exist and must be a `PluginManifest`.
2. JSON Schema: `plugin/plugin-manifest.schema.json`.
3. Compatibility: SPI version, Python version, and Penshot version.
4. Granted permissions: `granted_permissions` must be known permissions.
5. Duplicate registration: a given `plugin_id` may be registered only once.
6. Capability/port conflicts: a given capability or port may be provided by only one plugin.
7. Startup hook: a failure rolls back capabilities, ports, and the registration record.

The registry constructor validates the host permission set first; an unknown permission raises `PluginConfigurationError` outright.

## Capabilities

`Plugin.capabilities()` returns `Capability`:

| Field | Description |
| --- | --- |
| `capability_id` | Capability ID, containing at least one dot |
| `capability_version` | Capability version |
| `handler` | A synchronous or asynchronous handler |
| `permissions` | Permissions required to invoke it |

Invocation:

```python
result = await registry.invoke(
    "style.guard.enhanced",
    payload={"fragment_id": "frag_001"},
    capability_version="1.0",
    task_id="task_abc",
    script_id="script_001",
)
```

Behavior:

- A missing capability or a version mismatch raises `CapabilityNotFoundError`.
- Insufficient permissions raise `PluginPermissionError`.
- Handlers may return awaitables; the registry applies `await` uniformly.
- The request payload is deep-copied and wrapped as read-only, so plugins cannot modify the caller's object.

## `FilmPlan` enhancement

Enhancers are grouped by `phase`:

| Phase | Execution timing |
| --- | --- |
| `before` | Early in plan assembly, before final validation |
| `after` | After plan assembly is complete, before delivery |

Execution flow:

1. Collect all enhancers for the phase.
2. Each enhancer receives a **deep copy** of the candidate plan plus the plugin context.
3. Returning `None` means no modification.
4. Validate the fields, revision number, and extension namespace of the candidate plan.
5. After all enhancers have run, increment `revision` by 1 as a single step.
6. Record `api_version` and the `applied` history in `extensions["penshot.plugins"]`.
7. Run full contract validation again.

Failure semantics:

- If any enhancer raises, the enhancement process terminates and partial modifications are not retained.
- The revision number is incremented only by the host; plugins cannot modify it themselves.
- The enhanced plan must pass contract validation, otherwise the registry rejects the result.

## Port providers

`Plugin.ports()` returns `PortProvider`:

| Field | Description |
| --- | --- |
| `port_name` | Must be a registered `PortName` |
| `factory` | A factory that returns the port implementation |
| `permissions` | Permissions required to use the port |

Resolution rules:

- An unregistered port name is treated as not provided and returns `None`.
- Port conflicts are checked at registration time.
- Host authorization is checked at resolution time; missing authorization raises `PluginPermissionError`.
- The factory is called at resolution time, allowing lazy initialization.
- Plugin ports take precedence over community default implementations.

## Lifecycle

| Hook | Timing | Convention |
| --- | --- | --- |
| `configure(config)` | At registration | Reads plugin configuration |
| `configure_services(services)` | At registration | Obtains host services |
| `startup()` | At activation | Establishes resources |
| `shutdown()` | At unregistration | Releases resources |

`PluginServices` is a read-only set of services provided by the host; it does not include the workflow, task manager, or checkpointer.

## Batch registration and shutdown

| Method | Behavior |
| --- | --- |
| `register_all(plugins)` | Isolates individual failures by default and returns the list of failures |
| `unregister(plugin_id)` | Removes capabilities/ports, calls `shutdown`; shutdown failures only raise warnings |
| `close()` | Closes all plugins in reverse registration order |
| Context manager | `with PluginRegistry(...)` closes automatically |

Registration order affects which plugin owns a capability/port conflict; shutdown order is the reverse of registration.

## Discovery

```python
from penshot.plugins import discover_plugins

plugins = discover_plugins()
registry = PluginRegistry(plugins, granted_permissions={"workflow.extend"})
```

- The entry point group is `penshot.plugins`.
- A single plugin that fails to load is skipped with a warning, without affecting other plugins.
- Discovery only imports and instantiates; it does not grant permissions.

## Permission model

| Permission | Typical use |
| --- | --- |
| `model.invoke` | Invoke an LLM |
| `tool.execute` | Execute tools |
| `filesystem.read` / `write` | Read and write files |
| `network.connect` | Network access |
| `storage.read` / `write` | Storage reads and writes |
| `memory.read` / `write` | Memory reads and writes |
| `event.subscribe` | Event subscription |
| `workflow.extend` | Enhance the workflow and `FilmPlan` |
| `secret.read` | Read secrets |

Permissions must be declared in the manifest and granted by the host when constructing the registry; both declaration and grant are required.

## Error types

| Error | Scenario |
| --- | --- |
| `PluginConfigurationError` | Manifest, configuration, duplicate registration, or conflict |
| `PluginPermissionError` | Capability or port missing authorization |
| `PluginLifecycleError` | `startup` failure |
| `CapabilityNotFoundError` | Capability or version does not exist |
| `PluginConformanceError` | Testing tools detect a contract mismatch |

## Concurrency and isolation

- The registry itself does not take thread locks; a given `PluginRegistry` instance should be used within a single thread/event loop.
- Capability handlers may be asynchronous, and the registry awaits them uniformly.
- Enhancers run serially in registration order.
- A single plugin failure does not corrupt the registration state of other plugins.
- Plugins cannot access the internal state of the workflow directly.

## Related implementation

- Registry: `plugins/registry/registry.py`
- Public models: `plugins/api/models.py`
- Discovery: `plugins/registry/discovery.py`
- Testing: `plugins/testing.py`
