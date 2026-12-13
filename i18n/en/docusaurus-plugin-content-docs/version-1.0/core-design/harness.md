---
title: "Execution Governance Layer (harness)"
sidebar_label: "Execution Governance Layer"
description: "The PenShot 1.0 harness: request context, human decision conversion, environment variable trust boundaries, request configuration sanitization, and SSRF protection."
keywords: ["harness","context","human decisions","security","SSRF","environment variables","request sanitization","observability"]
sidebar_position: 8
---

`harness` does not implement storyboard business logic and is not responsible for orchestration. It solves three cross-cutting concerns: "how to safely obtain context during execution, how to handle human input, and how to constrain external configuration".

## Module layout

| Subdirectory | Responsibility |
| --- | --- |
| `harness/context/` | Request-level context variables |
| `harness/human/` | Human decision models, converters, and enhanced context |
| `harness/security/` | Environment variable references, request configuration sanitization, and SSRF protection |
| `harness/ports.py` | Checkpoint and observability extension ports (defined in `engine/ports/harness.py`) |

## Request context

`harness/context/shot_context.py` depends only on the standard library `contextvars` and does not depend on a web framework:

| Variable | Purpose |
| --- | --- |
| `script_id_ctx` | Current script ID |
| `user_id_ctx` | Current user ID |
| `session_id_ctx` | Current session ID |

Usage principles:

- The adapter layer sets the context at the request entry, and the business layer only reads it.
- The synchronous entry and asynchronous tasks each set their own context to avoid value leakage across threads/coroutines.
- When the context is missing, `None` is returned instead of raising an exception.
- This module is forbidden from importing frameworks such as FastAPI and Starlette.

## Human decisions

### Internal enum

`HumanDecisionType` defines 8 basic types:

| Type | Meaning |
| --- | --- |
| `CONTINUE` | Continue |
| `APPROVE` | Approve |
| `RETRY` | Retry |
| `ADJUST` | Adjust |
| `FIX` | Fix |
| `OPTIMIZE` | Optimize |
| `ESCALATE` | Escalate |
| `ABORT` | Abort |

### Converter

`HumanDecisionConverter` normalizes external input into 7 standard decisions, then maps them to `PipelineState`:

| Standard decision | Accepted input examples | Mapped state |
| --- | --- | --- |
| `CONTINUE` | `1`, `C`, `GO`, `OK`, `YES` | `success` |
| `APPROVE` | `2`, `A`, `PASS`, `ACCEPT` | `success` |
| `RETRY` | `3`, `R`, `RESTART`, `TRY_AGAIN`, `REPEAT` | `needs_retry` |
| `REPAIR` | `4`, `ADJUST`, `MODIFY`, `FIX`, `OPTIMIZE`, `ENHANCE` | `needs_repair` |
| `ESCALATE` | `5`, `E`, `MANAGER`, `SUPERVISOR`, `HELP` | `needs_human` |
| `ABORT` | `6`, `STOP`, `CANCEL`, `TERMINATE`, `Q` | `abort` |
| `EDIT_ASSET` | `7`, `ASSET_EDIT`, `编辑资产`, `资产编辑` | `needs_asset_edit` |

Behavior:

- Numbers, English abbreviations, and Chinese phrases are all supported.
- Unknown input defaults to `CONTINUE` with a warning recorded, so the flow is not blocked.
- In timeout scenarios, only `CONTINUE` and `ABORT` are allowed.
- When retries are exhausted, `RETRY` is rejected.
- The conversion history records the input, decision, state, and timestamp.

### Enhanced context

`human_enhanced_converter` supplements the standard conversion with:

- The current stage, errors, retry counts, and loop counters.
- An optional list of asset edits.
- Approval context and timeout markers.

The REST `intervention_id` validation and the NeoTask pause/resume protocol both depend on this layer.

## Environment variable trust boundary

`env_refs.py` handles `${VAR}` references uniformly:

| Rule | Behavior |
| --- | --- |
| Does not start with `$` | Treated as plaintext and returned as-is |
| Trusted context | Allows expansion of `${VAR}`, `${VAR:default}`, and `$VAR` |
| Untrusted context | Rejected outright, preventing external requests from reading the host environment |
| Variable name | Must match `^[A-Za-z_][A-Za-z0-9_]*$` |
| Masked placeholder | `**********` is treated as an empty value when read back |

Trusted contexts are enabled only by local configuration loading (`settings.yaml` / `.env`), are managed through `trusted_env_expansion()`, and are automatically reset on exit.

## Request configuration sanitization

External requests can submit a `ShotConfig`, but they cannot override host infrastructure:

| Field | Handling |
| --- | --- |
| `checkpoint_dir` | Reset to the server data directory |
| `postgres_uri` | Forced to empty |
| Infrastructure fields in a batch `config` | Removed outright |
| `llm` / `embed` / `image` | Validate the structure of provider sub-items |

Provider configuration supports both flat and `default` / `fallback` nested structures; illegal types raise `TypeError`, and illegal fields are rejected by Pydantic.

## SSRF protection

`ssrf.py` targets external outbound requests such as `callback_url` and works in three layers:

<div class="mermaid">flowchart LR
    A[Static URL validation] --&gt; B[DNS resolution and public address validation]
    B --&gt; C[Issue the request from the pinned, validated IP]</div>

### Static validation

- Only `http` / `https` are allowed.
- Credentials embedded in the URL are rejected.
- Dangerous ports are rejected.
- Internal host names such as `localhost`, `.local`, and `.internal` are rejected.
- Private, loopback, link-local, multicast, reserved, and metadata addresses are rejected.
- IPv4 addresses embedded in IPv6 transition mechanisms (mapped / 6to4 / Teredo / NAT64) are checked.

### DNS validation

- All records are resolved within the timeout and concurrency limits.
- If any record is not a public address, the request is rejected.
- DNS rebinding is prevented: the actual TCP connection is pinned to the validated IP while the original Host and HTTPS SNI are preserved.

### Allow policies

`SsrfPolicy` supports:

| Configuration | Purpose |
| --- | --- |
| `allow_private_networks` | Relaxes only RFC1918 / ULA private networks; loopback, link-local, and metadata addresses are still rejected |
| `host_allowlist` | Allows specific host names explicitly |
| `dns_timeout` | DNS timeout |
| `max_concurrent_lookups` | Concurrency limit for resolution |

:::warning

Do not disable SSRF validation simply to "make callbacks go through". Prefer `host_allowlist` or a controlled gateway, and restrict the source of callback addresses.

:::

## Observability and checkpoint ports

Although they are defined in `engine/ports/harness.py`, these two ports are directly related to the cross-cutting responsibilities of the harness:

| Port | Description |
| --- | --- |
| `CheckpointStorePort` | Creates and releases checkpoint views per task |
| `ObservabilityExporterPort` | Exports flat event dictionaries; implementations must return quickly and must not raise |
| `NoOpObservabilityExporter` | The community default, which discards all events |

## Interaction with each layer

| Caller | Usage |
| --- | --- |
| REST / MCP / CLI | Sets the request context, sanitizes configuration, and validates callback URLs |
| Workflow | Reads context, pauses/resumes, and converts approvals |
| Runtime | Injects observability and checkpoint ports |
| NeoTask | Human decision protocol and task recovery |

## Failure modes

| Scenario | Behavior |
| --- | --- |
| Untrusted configuration contains `${VAR}` | Rejected with an error |
| Illegal environment variable name | Rejected with an error |
| Callback URL points to a private network | Rejected |
| DNS resolution times out | Rejected |
| Unknown human input | Defaults to `CONTINUE` with a warning |
| Retry selected after a timeout | Judged illegal and reverted to continue |
| Observability exporter raises | Should not happen; the host logs it and continues |

## Related implementation

- Context: `harness/context/shot_context.py`
- Human decisions: `harness/human/`
- Security: `harness/security/env_refs.py`, `request_config.py`, `ssrf.py`
- Ports: `engine/ports/harness.py`
