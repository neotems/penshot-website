---
title: "Model Routing"
sidebar_label: "Model Routing"
description: "Model capability registry, routing features, rule matching, duration fallback, and prompt adaptation in PenShot 1.0."
keywords: ["model routing","capability registry","RoutePlan","text-to-video","image-to-video","runway","kling","sora"]
sidebar_position: 3
---

Video models differ noticeably in duration, text rendering, character consistency, camera control, and aesthetic tendencies. Model routing's job is to **choose a more suitable model and generation mode for each fragment and output an explainable decision**.

## Use Cases

- When fragments contain text that must be rendered clearly (subtitles, signage), the `critical_text` rule routes them to a model with stronger text rendering first.
- When multi-character long fragments need high character consistency, prefer a higher-consistency model and image-to-video mode.
- When a fragment exceeds the default model's max duration, duration fallback selects a candidate model that can cover its length.
- When you need to separate cinematic / realistic / anime styles or control first/last frames, match the target model through routing features and generation modes.

## Capability Registry

Built-in models:

| Model | Max Duration | Image-to-Video | Camera Control | Text Rendering | Character Consistency | Style Bias |
| --- | --- | --- | --- | --- | --- | --- |
| `runway_gen4` | 10s | Yes | Yes | 0.5 | 0.8 | Cinematic |
| `kling_3` | 10s | Yes | Yes | 0.7 | 0.9 | Realistic |
| `luma_dream` | 5s | Yes | Yes | 0.6 | 0.7 | Cinematic |
| `sora_2` | 60s | No | No | 0.95 | 0.85 | Realistic |
| `pika_2` | 4s | Yes | Yes | 0.4 | 0.6 | Anime |

Custom model capabilities can be registered through `register_model()`.

## Routing Features

Each fragment is first reduced to a set of deterministic features:

| Feature | Values | Source |
| --- | --- | --- |
| `has_critical_text` | bool | Whether the fragment contains text that must be rendered clearly |
| `motion_complexity` | low / medium / high | Action description and camera movement |
| `character_consistency_need` | low / medium / high | Whether a character is the main subject |
| `style_bias` | realistic / cinematic / anime | Global style and prompts |
| `duration` | seconds | Fragment duration |
| `needs_first_last_frame` | bool | Whether first/last frame control is required |

## Default Rules

Rules are matched from the highest `priority` downward, and matching stops at the first hit:

| Priority | Rule | Condition | Target | Mode |
| --- | --- | --- | --- | --- |
| 100 | `critical_text` | Contains critical text | `kling_3` | Image-to-video |
| 90 | `high_consistency` | High character consistency requirement | `kling_3` | Image-to-video |
| 80 | `complex_motion` | High motion complexity | `sora_2` | Text-to-video |
| 70 | `anime_style` | Anime style | `kling_3` | Text-to-video |
| 60 | `cinematic_long_take` | Cinematic and duration ≥ 8s | `runway_gen4` | Text-to-video |

When no rule matches, `routing.default_model` is used (`kling_3` by default).

## Configuration

`settings.yaml`:

```yaml
routing:
  enabled: true
  default_model: "kling_3"
  rules:
    - name: "critical_text"
      priority: 100
      conditions:
        has_critical_text: true
      model: "kling_3"
      mode: "image_to_video"
    - name: "complex_motion"
      priority: 80
      conditions:
        motion_complexity: "high"
      model: "sora_2"
      mode: "text_to_video"
```

`conditions` supports:

| Condition | Description |
| --- | --- |
| `has_critical_text` | Whether critical text is present |
| `character_consistency_need` | Consistency requirement |
| `motion_complexity` | Motion complexity |
| `style_bias` | Style bias |
| `min_duration` / `max_duration` | Duration range |
| `needs_first_last_frame` | Whether first/last frame control is required |

Rules that reference an unregistered model are skipped, so routing never produces output that downstream cannot consume.

## Duration Fallback

When the target model's maximum duration cannot cover the fragment:

1. Select candidates from registered models with `max_duration >= fragment duration`.
2. Prefer the model with higher character consistency.
3. When consistency is equal, choose the model with the smaller maximum duration, avoiding excess capability.
4. Record `duration_fallback:<model>` in the routing reason.

## Generation Modes

| Mode | Behavior |
| --- | --- |
| `text_to_video` | Generates video directly from the prompt |
| `image_to_video` | Generates a static first frame first, then lets the image-to-video model drive the motion |

Image-to-video mode adds:

| Field | Description |
| --- | --- |
| `asset_ref` | Asset anchor reference |
| `image_prompt` | Text-to-image prompt for the first frame, capturing the static moment before the action starts |
| `motion_prompt` | The action sequence after the first frame |
| `first_frame_instruction` | Instruction for downstream first-frame generation |

Switching to text-to-video clears these fields, preventing downstream from receiving stale assets.

## Output

`FilmPlan.model_route_plan.routes` and `instructions.route_plan` both contain routing results:

```json
{
  "routes": [
    {
      "fragment_id": "frag_001",
      "target_model": "kling_3",
      "reason": "rule:high_consistency",
      "mode": "image_to_video",
      "asset_ref": "s3://bucket/assets/char_001_front.png",
      "capability": {
        "model_name": "kling_3",
        "max_duration": 10.0,
        "supports_image_to_video": true,
        "character_consistency": 0.9
      },
      "warnings": []
    }
  ]
}
```

`instructions.route_plan.adapted_packages` also contains each fragment's model-specific prompt, negative prompt, duration, camera, and structured camera parameters.

## Adapters

The model adapter is responsible for converting generic prompts into the target model's expression:

- Length trimming and keyword retention.
- Rewriting of style, camera, duration, and camera parameters.
- Splitting the first-frame and motion prompts for image-to-video.
- Degrading unsupported structured parameters into natural language.

`ModelAdapterPort` can be replaced by a plugin; the default implementation is `DefaultModelAdapter`.

## Debugging Tips

| Symptom | Investigation |
| --- | --- |
| Fragments always hit the same rule | Check whether priorities and conditions are too broad |
| Routed to a model without image-to-video support | Check the rule's `mode` and the model capability |
| Duration was handled by fallback | Look for `duration_fallback` in `reason` |
| Downstream cannot consume the output | Check whether both `model_route_plan` and `instructions` read the correct fields |
| Style drift | Check whether `style_bias` extraction and `style_profile` agree |

## Notes and Recommendations

- Default rules are matched from highest to lowest `priority` and stop at the first hit; before adding a rule, make sure it does not shadow existing rules.
- Rules that reference unregistered models are skipped; register custom models with `register_model()` before referencing them in `routing.rules`.
- Image-to-video requires the target model to support `supports_image_to_video`; switching back to text-to-video clears `asset_ref`, `image_prompt`, and related fields.
- When the target model `max_duration` is insufficient, duration fallback applies and records `duration_fallback:<model>` in `reason`; check `reason` first when debugging routing anomalies.
- Routing is a deterministic step whose failures only warn and continue; however, an empty prompt makes the `route_model` node `FAILED`.

## Related Implementation

- Routing engine: `providers/model_adapter/model_router.py`
- Capability registry: `providers/model_adapter/capability_registry.py`
- Routing models: `providers/model_adapter/model_models.py`
- First-frame construction: `providers/model_adapter/first_frame_builder.py`
