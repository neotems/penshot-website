---
title: "Plugin Runtime"
sidebar_label: "Plugin Runtime"
description: "The host side of plugins: registration and validation, capability calls, FilmPlan enhancement, port resolution, lifecycle, and permissions."
keywords: ["plugin runtime","PluginRegistry","registry","enhancer","port","permission","lifecycle"]
sidebar_position: 9
---

This page covers the host view: how plugins are registered, validated, invoked, and closed. For authoring plugins see [Plugin Development](../integrations/plugins.md).

## Use Cases

- When the host needs to register, validate, and activate plugins, use `PluginRegistry` and manifest schema validation.
- When invoking plugin capabilities or running `FilmPlan` enhancers by phase, the registry schedules and validates them uniformly.
- When resolving ports provided by plugins, rely on the registry port resolution and permission checks.
- When discovering installed plugins, use `discover_plugins` to read the `penshot.plugins` entry point group.

## Composition

| Module | Responsibility |
| --- | --- |
| `plugins/api/` | Public models: manifests, capabilities, permissions, enhancers, ports, host services |
| `plugins/registry/` | Registry, validation, invocation, enhancement, port resolution, discovery |
| `plugins/testing.py` | Conformance checks and test helpers |

`plugins` depends only on public APIs, `core.contracts`, and port declarations; it never imports workflow, task, or checkpoint implementations.

## Registration Flow

<div class="mermaid">flowchart TB
    A[register plugin] --&gt; B[validate object shape]
    B --&gt; C[manifest JSON Schema]
    C --&gt; D[compatibility checks]
    D --&gt; E{already registered?}
    E --&gt;|yes| F[duplicate registration error]
    E --&gt;|no| G{enabled?}
    G --&gt;|no| H[skip]
    G --&gt;|yes| I[configure]
    I --&gt; J[inject PluginServices]
    J --&gt; K[collect capabilities/enhancers/ports]
    K --&gt; L{conflict?}
    L --&gt;|yes| M[roll back and raise]
    L --&gt;|no| N[write index]
    N --&gt; O[startup]
    O --&gt;|failure| P[roll back registration]
    O --&gt;|success| Q[active]</div>

Validation order: object shape → manifest schema → SPI / Python / Penshot compatibility → permission validity → duplicate registration → capability and port conflicts → startup hook. A failing `startup()` rolls back capabilities, ports, and the record; an unknown host permission raises `PluginConfigurationError` at construction.

## Capabilities

`Plugin.capabilities()` returns `Capability`: `capability_id` (must contain a dot), `capability_version`, `handler`, `permissions`.

```python
result = await registry.invoke(
    "style.guard.enhanced",
    payload={"fragment_id": "frag_001"},
    capability_version="1.0",
    task_id="task_abc",
)
```

- Missing capability or version raises `CapabilityNotFoundError`; missing permission raises `PluginPermissionError`.
- Handlers may be sync or async; the registry awaits both.
- Payloads are deep-copied and read-only wrapped, so plugins cannot mutate caller objects.

## `FilmPlan` Enhancement

| Phase | Timing |
| --- | --- |
| `before` | Early assembly, before final validation |
| `after` | After assembly, before delivery |

1. Collect all enhancers for the phase and run them serially in registration order.
2. Each receives a **deep copy** of the candidate plan plus plugin context; returning `None` means no change.
3. Validate fields, revision, and the extension namespace.
4. After all succeed, the host increments `revision` and records `api_version` and applied history in `extensions["penshot.plugins"]`.
5. Run full contract validation again.

Any enhancer raising aborts the whole enhancement and no partial change survives; only the host increments revisions; the enhanced plan must pass contract validation.

## Port Providers

`Plugin.ports()` returns a `PortProvider`: `port_name` (must be a registered `PortName`), `factory`, and `permissions`.

- Unregistered port names count as not provided and resolve to `None`.
- Conflicts are checked at registration; authorization is checked at resolution and raises `PluginPermissionError`.
- Factories are called at resolution time, allowing lazy initialization; plugin ports win over community defaults.

## Lifecycle and Shutdown

| Hook | Timing | Contract |
| --- | --- | --- |
| `configure` / `configure_services` | Registration | Read config, receive host services |
| `startup` | Activation | Acquire resources |
| `shutdown` | Unregistration | Release resources; failures only warn |

`register_all` isolates individual failures and returns the failure list; `unregister` removes capabilities and ports then calls `shutdown`; `close()` shuts down in reverse order, and `with PluginRegistry(...)` does it automatically.

## Discovery

```python
from penshot.plugins import discover_plugins

plugins = discover_plugins()
registry = PluginRegistry(plugins, granted_permissions={"workflow.extend"})
```

The entry point group is `penshot.plugins`. A plugin that fails to load is skipped with a warning, and discovery never grants permissions.

## Permissions and Errors

| Permission | Typical use |
| --- | --- |
| `model.invoke` / `tool.execute` | Call an LLM, execute tools |
| `filesystem.read` / `write` | Read and write files |
| `network.connect` / `secret.read` | Network access, read secrets |
| `storage.read` / `write`, `memory.read` / `write` | Storage and memory access |
| `event.subscribe` / `workflow.extend` | Event subscription, workflow and `FilmPlan` enhancement |

Permissions must be declared in the manifest and granted by the host; both are required.

| Error | Scenario |
| --- | --- |
| `PluginConfigurationError` | Manifest, config, duplicate registration, conflicts |
| `PluginPermissionError` | Missing authorization for a capability or port |
| `PluginLifecycleError` | `startup` failure |
| `CapabilityNotFoundError` | Unknown capability or version |
| `PluginConformanceError` | Contract mismatch found by test helpers |

## Concurrency and Isolation

The registry takes no thread lock, so a single instance belongs to one thread or event loop. Enhancers run serially, a failing plugin never breaks other registrations, and plugins cannot read workflow internals.

## Notes and Recommendations

- The registry does not use thread locks; a single instance should be used within one thread or event loop to avoid concurrent registration and invocation.
- Enhancers receive a deep-copied candidate plan and returning `None` means no change; if any enhancer raises, the whole enhancement aborts and leaves no partial modifications.
- The revision number can only be incremented by the host; plugins must not rewrite `revision`, and enhanced results must pass contract validation again.
- Permissions require both manifest declaration and host grant; unknown host permissions cause `PluginConfigurationError` at construction time.
- A failed `startup()` rolls back registration, while a failed `shutdown()` only warns; release resources with `with PluginRegistry(...)` or an explicit `close()`.
