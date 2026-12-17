---
title: "Execution Harness"
sidebar_label: "Execution Harness"
description: "The cross-cutting concerns harness solves: request context, human decision conversion, env trust boundaries, config sanitization, and SSRF protection."
keywords: ["harness","context","human decision","security","SSRF","environment variables","config sanitization"]
sidebar_position: 8
---

`harness` implements no storyboard business and no orchestration. It handles three cross-cutting problems: **getting context safely, processing human input, and constraining external configuration**.

| Subdirectory | Responsibility |
| --- | --- |
| `harness/context/` | Request-scoped context variables |
| `harness/human/` | Human decision models, converters, enhanced context |
| `harness/security/` | Environment references, config sanitization, SSRF protection |

## Use Cases

- When the adapter layer needs to set `script_id`, `user_id`, and `session_id` context at the request entry, use `harness/context`.
- When console input, English abbreviations, or Chinese phrases must be normalized into seven standard decisions, use `HumanDecisionConverter`.
- When you need to constrain the `ShotConfig` submitted by external requests, rely on config sanitization to reset infrastructure fields.
- When validating outbound addresses such as `callback_url`, rely on the static and DNS checks in SSRF protection.

## Request Context

`shot_context.py` depends only on the standard `contextvars` module and exposes `script_id_ctx`, `user_id_ctx`, and `session_id_ctx`.

- The adapter layer sets them at the request entry; business layers only read.
- Sync and async paths set their own values to avoid leaking across threads or coroutines.
- Missing context returns `None` instead of raising; the module must not import web frameworks.

## Human Decisions

`HumanDecisionConverter` normalizes numbers, English shorthands, and Chinese phrases into seven standard decisions:

| Decision | Input examples | Mapped state |
| --- | --- | --- |
| `CONTINUE` | `1`, `C`, `GO`, `OK` | `success` |
| `APPROVE` | `2`, `A`, `PASS` | `success` |
| `RETRY` | `3`, `R`, `RESTART` | `needs_retry` |
| `REPAIR` | `4`, `ADJUST`, `FIX`, `OPTIMIZE` | `needs_repair` |
| `ESCALATE` | `5`, `E`, `MANAGER` | `needs_human` |
| `ABORT` | `6`, `STOP`, `CANCEL`, `Q` | `abort` |
| `EDIT_ASSET` | `7`, `ASSET_EDIT`, `编辑资产` | `needs_asset_edit` |

- Unknown input defaults to `CONTINUE` with a warning, so the flow never stalls.
- On timeout only `CONTINUE` and `ABORT` are allowed; when retries are exhausted, `RETRY` is rejected.
- Conversion history records input, decision, state, and timestamp.

`human_enhanced_converter` adds the current stage, error, retry count, loop count, asset edits, and approval context; REST `intervention_id` checks and NeoTask pause/resume rely on it.

## Environment Trust Boundary

`env_refs.py` handles `${VAR}` references:

| Rule | Behavior |
| --- | --- |
| Not starting with `$` | Returned verbatim as plain text |
| Trusted context | Expands `${VAR}`, `${VAR:default}`, and `$VAR` |
| Untrusted context | Rejected, so external requests cannot read host environment |
| Variable name | Must match `^[A-Za-z_][A-Za-z0-9_]*$` |
| Masked placeholder | `**********` reads back as empty |

Trusted context is opened only by local config loading (`settings.yaml` / `.env`), managed by `trusted_env_expansion()`, and reset on exit.

## Config Sanitization

External requests may submit a `ShotConfig` but must not override host infrastructure:

| Field | Handling |
| --- | --- |
| `checkpoint_dir` | Reset to the server data directory |
| `postgres_uri` | Forced empty |
| Infrastructure fields in batch `config` | Stripped |
| `llm` / `embed` / `image` | Provider sub-structure validated; wrong types raise `TypeError` |

## SSRF Protection

`ssrf.py` guards outbound calls such as `callback_url` in three layers:

<div class="mermaid">flowchart LR
    A[static URL validation] --&gt; B[DNS resolution and public check] --&gt; C[request pinned to the verified IP]</div>

- **Static checks**: only `http` / `https`; reject credentials, dangerous ports, `localhost` and `.local` / `.internal`, private and metadata addresses, and IPv4 embedded in IPv6 transition forms.
- **DNS checks**: resolve all records within timeout and concurrency limits; reject if any record is non-public; pin the TCP connection to the verified IP while preserving Host and HTTPS SNI to prevent DNS rebinding.

| Policy | Effect |
| --- | --- |
| `allow_private_networks` | Relaxes RFC1918 / ULA only; loopback, link-local, and metadata stay blocked |
| `host_allowlist` | Exact allowlist of hostnames |
| `dns_timeout` / `max_concurrent_lookups` | DNS timeout and lookup concurrency |

:::warning

Do not disable SSRF checks just to make a callback work. Use `host_allowlist` or a controlled gateway and restrict where callback URLs come from.

:::

## Checkpoints and Observability

`CheckpointStorePort` creates and releases checkpoint views per task. `ObservabilityExporterPort` exports flat event dictionaries and must return quickly without raising; the default `NoOpObservabilityExporter` drops everything.

## Failure Modes

| Case | Behavior |
| --- | --- |
| `${VAR}` in untrusted config / invalid name | Rejected with an error |
| Callback URL resolves to a private address / DNS timeout | Rejected |
| Unknown human input | Defaults to `CONTINUE` with a warning |
| Retry chosen after timeout | Invalid, falls back to continue |
| Exporter raises | Host logs and continues |

## Notes and Recommendations

- `ObservabilityExporterPort` implementations must return quickly and never raise; move slow or blocking work to a background queue so the main flow is not slowed down.
- Unknown human input defaults to `CONTINUE` with a warning; validate input enums on the caller side so unexpected actions are not silently accepted.
- `${VAR}` references and invalid variable names in untrusted config are rejected outright; never load external request content as trusted config.
- Callback addresses go through SSRF validation, so avoid relying on internal-network callback domains.
- Choosing retry after timeout is invalid and falls back to continue; orchestration code must not assume a timeout always leads to a retry.
- When adding a new port implementation, keep the default no-op implementation (such as `NoOpObservabilityExporter`) working for tests and minimal deployments.
