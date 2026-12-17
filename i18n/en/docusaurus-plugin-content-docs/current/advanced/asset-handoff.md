---
title: "Asset Plan and Handoff"
sidebar_label: "Asset Plan and Handoff"
description: "How PenShot emits a declarative asset plan, consumes downstream backfill manifests, and attaches asset references back to fragment prompts."
keywords: ["asset plan","asset_plan","asset_manifest","character turnaround","prop","scene anchor","downstream integration"]
sidebar_position: 2
---

PenShot's default strategy is to **declare assets only, not generate them**. Downstream systems can generate character turnarounds, prop stills, and scene anchors on demand, then backfill them through `asset_manifest`. This lets asset generation and storyboard planning evolve independently.

## Use Cases

- When handing character sheets, prop stills, and scene anchors to a downstream asset generation service, use the declarative asset plan (`plan` mode).
- When downstream has already generated assets, backfill `asset_id` and `asset_ref` via `asset_manifest` so fragment prompts carry real references.
- When you need to produce static anchors locally, explicitly enable the image generation configuration (`generated` mode).
- When asset prompts must be corrected during human approval, use `EDIT_ASSET` to invalidate old references and rebuild the asset plan.

## Three Modes

| Mode | Behavior |
| --- | --- |
| `plan` | Outputs only asset specifications and prompts without calling any image generation API (default) |
| `manifest` | Consumes a downstream backfill manifest and binds `asset_id` to the real `asset_ref` |
| `generated` | After text-to-image configuration is explicitly enabled, generates static assets locally and writes them to disk |

:::note

All three modes involve **static assets** only and do not include video generation.

:::

## Asset Types

| Type | `asset_type` | Description |
| --- | --- | --- |
| Character turnaround | `character_sheet` | Front, side, back, and other views |
| Key prop | `prop` | Prop still, optionally with state variants |
| Scene anchor | `scene` | Scene still, used to lock location, time, and lighting |

## Asset Plan Structure

`instructions.asset_plan` and `data["asset_plan"]` share the same structure:

```json
{
  "schema_version": "1.0",
  "task_id": "task_abc",
  "script_id": "script_001",
  "style_anchor": {
    "style": "cinematic",
    "palette": "warm"
  },
  "assets": [
    {
      "asset_id": "char_001",
      "asset_type": "character_sheet",
      "owner_name": "林然",
      "image_prompt": "25 岁女性，白色毛衣，长发，正面/侧面/背面三视图，干净背景",
      "negative_prompt": "blurry, distorted, extra fingers",
      "size": "1024x1024",
      "views": ["front", "side", "back"],
      "usage": {
        "characters": ["林然"],
        "scenes": ["咖啡馆"],
        "fragments": ["frag_001", "frag_002"]
      },
      "consistency": {
        "identity_lock": true,
        "preferred_view": "front",
        "seed": 123456
      },
      "state_variants": [],
      "status": "pending",
      "asset_ref": "",
      "metadata": {}
    }
  ],
  "created_at": "2026-12-13T06:00:00"
}
```

Key fields:

| Field | Purpose |
| --- | --- |
| `asset_id` | Canonical asset identifier, used by downstream backfill |
| `usage` | Declares which characters/scenes/fragments use the asset, enabling on-demand generation |
| `consistency` | Identity lock, preferred view, suggested seed |
| `state_variants` | Prop states in different fragments, such as `crumpled → balled` |
| `status` | `pending` / `generated` / `failed` / `skipped` |
| `asset_ref` | Local or downstream reference after generation |

## Downstream Backfill

After downstream asset generation completes, construct an `AssetManifest`:

```json
{
  "schema_version": "1.0",
  "task_id": "task_abc",
  "script_id": "script_001",
  "generated_at": "2026-12-13T06:10:00Z",
  "bindings": [
    {
      "asset_id": "char_001",
      "view": "front",
      "asset_ref": "s3://bucket/assets/char_001_front.png",
      "model": "flux-1.1-pro",
      "seed": 123456,
      "checksum": "sha256:...",
      "source": "asset-worker",
      "generated_at": "2026-12-13T06:09:00Z",
      "revision": 1,
      "error": ""
    }
  ],
  "asset_id_map": {
    "char_001": "downstream_char_8891"
  }
}
```

Backfill rules:

- `bindings` can also be written as `assets`, and the system converts it automatically.
- `asset_id_map` is used when downstream renames assets; resolution looks up the mapped ID first and then falls back to the canonical ID.
- For assets that were not backfilled or failed to generate, `resolve_ref` returns an empty string.
- Backfill is passed through `penshot.plan(..., asset_manifest=...)` or as a task submission parameter.

## How Asset References Enter Results

After backfill, routing and prompts carry asset references:

- `model_route_plan.routes[*].asset_ref`
- `instructions.route_plan.adapted_packages[*].asset_ref`
- In image-to-video mode, `image_prompt`, `motion_prompt`, and `first_frame_instruction` are generated as well.

Downstream fetches the image by `asset_ref` and then passes the first-frame image to the image-to-video model.

## Manually Editing Asset Prompts

Human approval supports `EDIT_ASSET`:

- Only `image_prompt` and `negative_prompt` may be modified.
- After a prompt changes, the old `asset_ref` becomes invalid and the status returns to `pending`.
- The asset node rebuilds the plan using the new prompts.
- Edit records are written to `metadata`: `human_edited`, `edit_source`, `edit_revision`.

## Reading Results

Task results provide all of the following:

| Path | Content |
| --- | --- |
| `data["film_plan"]` | The trimmed complete contract |
| `data["asset_plan"]` | Asset plan |
| `data["asset_manifest"]` | Backfill manifest (if any) |
| `data["instructions"]` | Compatibility view, containing `asset_plan` and `route_plan` |
| `data["asset_generation"]` | Asset generation report (compatibility field) |

```python
result = agent.wait_for_result(task_id)
data = result.data

asset_plan = data["asset_plan"]
manifest = data["asset_manifest"]
packages = data["instructions"]["route_plan"]["adapted_packages"]

for package in packages:
    print(package["fragment_id"], package["mode"], package["asset_ref"])
```

## Recommended Handoff Order

<div class="mermaid">flowchart LR
    A[PenShot planning] --&gt; B[Read asset_plan]
    B --&gt; C[Downstream generates assets]
    C --&gt; D[Construct asset_manifest]
    D --&gt; E[Backfill and rerun or continue]
    E --&gt; F[Generate video by asset_ref]</div>

1. First run planning once to obtain the `asset_plan`.
2. Downstream generates only the necessary assets according to `usage`, avoiding wasteful full generation.
3. After generation completes, construct an `asset_manifest` and backfill it.
4. Downstream executes video generation according to fragment routing and `asset_ref`.

## Notes and Recommendations

- The default `plan` mode only outputs asset specs and prompts without calling any image generation API; all three modes cover static assets only and never video generation.
- `resolve_ref` returns an empty string for assets that were not backfilled or failed to generate; downstream must handle this fallback and must not assume `asset_ref` always exists.
- When backfilling, `bindings` may also be written as `assets`; when renaming via `asset_id_map`, resolution checks the mapped ID first and then falls back to the canonical ID.
- After a manual `EDIT_ASSET`, the old `asset_ref` becomes invalid and the status returns to `pending`; downstream must not keep using the old reference.
- Downstream should generate only the assets it needs based on `usage` to avoid wasteful full generation, then hand them off to video generation by `asset_ref`.

## Related Implementation

- Asset models: `providers/assets/asset_models.py`
- Asset planning: `providers/assets/asset_generator_agent.py`
- Asset execution: `providers/assets/execution_adapter.py`
- Backfill validation: `providers/assets/asset_ref_validation.py`
