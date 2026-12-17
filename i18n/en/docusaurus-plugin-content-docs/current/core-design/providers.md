---
title: "Provider Layer"
sidebar_label: "Provider Layer"
description: "What providers cover: the LLM factory, cache, image generation, model adapter, and asset generation, plus common configuration."
keywords: ["providers","LLM factory","cache","text-to-image","model adapter","asset generation","Flux"]
sidebar_position: 7
---

`providers` answers "how external capabilities are called". It takes no part in orchestration and holds no business flow; upper layers reach it through ports or factories.

| Subdirectory | Responsibility |
| --- | --- |
| `providers/llm/` | LLM clients and the client factory |
| `providers/cache/` | LLM cache and adaptive cache |
| `providers/image/` | Text-to-image clients and registry |
| `providers/model_adapter/` | Model capabilities, routing, prompt adaptation, first frame |
| `providers/assets/` | Asset planning, generation, and backfill validation |

## Use Cases

- When choosing an LLM provider and configuring keys, timeouts, and retries, use the client factory in `providers/llm`.
- When caching LLM results or replacing the cache implementation, use `LLMCache` / `AdaptiveLLMCache` or inject a custom `CachePort`.
- When explicitly generating static character, scene, and prop assets, enable the image generation configuration.
- When using a private model gateway, going fully offline, or customizing model capabilities, see the injection and selection guidance.

## LLM

| Provider | Client |
| --- | --- |
| `openai` | `OpenAIClient` |
| `deepseek` | `DeepSeekClient` |
| `qwen` | `QwenClient` |
| `ollama` | `OllamaClient` |

`providers/llm/huggingface_client.py` exists but is not registered; do not treat it as an available provider.

Common `LLMBaseConfig` fields:

| Field | Default | Notes |
| --- | --- | --- |
| `base_url` | empty | OpenAI-compatible endpoint |
| `api_key` | empty | Supports `${ENV_VAR}`, expanded only in trusted config loading |
| `model_name` | empty | Model name |
| `timeout` / `max_retries` | `60` / `3` | Request timeout and retries |
| `temperature` / `max_tokens` | `0.1` / `4096` | Sampling temperature and output cap |
| `response_format` | `json_object` | Structured output |

`LLMConfig` supports `default` and `fallback`; without a key, agents degrade to rule implementations.

## Cache

| Cache | Key settings | Behavior |
| --- | --- | --- |
| `LLMCache` | `ttl_seconds=3600`, `max_size=100` | Keys combine model, prompt, and temperature; enforces a minimum quality score; evicts by age |
| `AdaptiveLLMCache` | — | Candidate-then-confirm via `get` / `set` / `accept` / `reject` / `get_stats` |

`CachePort` is replaceable by plugins, and `CommunityRuntime` registers the active port as the global LLM cache hook.

## Image Generation

Produces **static assets only**, never video.

- `enabled=False` by default; no real calls are made.
- Unregistered providers fall back to `flux` with a warning; a failed `default` tries `fallback`.
- An empty output directory resolves to `data_output/assets`.
- Returns `ImageGenerationResult` with provider, model, path, and error.

## Model Adapter and Assets

| Component | Role |
| --- | --- |
| `DefaultModelAdapter` | Default `ModelAdapterPort` |
| `capability_registry` | Built-in model capabilities and registration |
| `model_router` | Feature extraction, rule matching, duration fallback |
| `first_frame_builder` | First frame, motion, and first-frame instructions |
| `AssetGeneratorAgent` | Plans character, scene, and prop assets |
| `asset_ref_validation` | Asset reference and manifest validation |

See [Model Routing](../advanced/model-routing.md), [First Frame and Image-to-Video](../advanced/first-frame.md), and [Asset Planning and Handoff](../advanced/asset-handoff.md).

## Injection and Selection

<div class="mermaid">flowchart TB
    A[CommunityRuntime] --&gt; B{explicit injection?}
    B --&gt;|yes| C[caller implementation]
    B --&gt;|no| D{plugin provides?}
    D --&gt;|yes| E[plugin port]
    D --&gt;|no| F[community default]</div>

| Scenario | Recommendation |
| --- | --- |
| Private model gateway | Custom `base_url` and `api_key`, or replace `model_adapter` |
| Multi-tenant cache | Inject a custom `CachePort` |
| Fully offline | `enable_llm=False` and no image generation |
| Async asset generation | Backfill through `asset_manifest` instead of blocking the main flow |
| Custom model capability | Register with `register_model()` then configure routing rules |

## Security

- `${ENV_VAR}` in `api_key` expands only in trusted config loading; references from external requests are rejected.
- Keys never reach logs or persistence; a masked placeholder reads back as empty.
- Outbound addresses such as `callback_url` go through SSRF validation.
- Image generation is off by default to avoid unintended spend.

## Notes and Recommendations

- Inject keys only through environment variables or trusted config; do not put `${ENV_VAR}` references in external request parameters, as they are rejected.
- Keys are never written to logs or persistence, and reading back a masked placeholder yields an empty value; do not use the read-back value to verify configuration.
- For private gateways, prefer custom `base_url` and `api_key`, and only replace `model_adapter` when the protocol truly differs.
- For fully offline deployments, set `enable_llm=False` and disable image generation to guarantee no outbound calls.
- External callback addresses are SSRF-validated; confirm the target is publicly reachable and avoid blocking the main flow.
- After changing model routing or provider configuration, validate on a small sample script before opening up batch tasks.
