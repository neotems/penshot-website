---
title: "First Frame and Image-to-Video"
sidebar_label: "First Frame and Image-to-Video"
description: "How PenShot 1.0 generates a static first frame, motion prompt, and first-frame instruction for each fragment and hands them to an image-to-video model."
keywords: ["first frame","image-to-video","first_frame_instruction","image_to_video","motion_prompt","asset anchor"]
sidebar_position: 4
---

Image-to-video models need a static first frame and then generate video from a motion prompt. First-frame quality directly determines whether character identity, composition, and scene stay stable, so PenShot splits the first frame into its own step instead of letting the model improvise.

## Use Cases

- When a fragment is routed as `image_to_video`, prepare the first-frame prompt, motion prompt, and first-frame instruction for the image-to-video model.
- When character sheets or scene stills have been backfilled, use asset anchors to lock identity, wardrobe, and lighting in the first frame.
- When you need to control the starting frame and what happens next separately, use `image_prompt` and `motion_prompt` respectively.
- Before downstream video generation, fetch the first frame by `asset_ref`, or generate it from `image_prompt` when no asset exists.

## Two-Stage Generation

<div class="mermaid">flowchart LR
    A[Fragment prompt] --&gt; B[Static first-frame prompt]
    B --&gt; C[Text-to-image]
    C --&gt; D[First-frame image]
    A --&gt; E[Motion prompt]
    D --&gt; F[Image-to-video]
    E --&gt; F
    F --&gt; G[Video fragment]</div>

| Stage | Input | Output |
| --- | --- | --- |
| First frame | Fragment description, character anchors, scene anchors, style | `image_prompt` |
| Motion | Fragment action, camera movement, rhythm | `motion_prompt` |
| Downstream execution | First-frame image + motion prompt | Video fragment |

PenShot produces only prompts and instructions; it does not call the video generation API.

## How the First-Frame Prompt Is Composed

The first-frame prompt combines:

1. **Shot size**: medium shot, close-up, over-the-shoulder, etc.
2. **Character appearance anchors**: hairstyle, clothing, age, accessories.
3. **Scene anchors**: location, time, weather, lighting.
4. **Style anchors**: global style, color palette, texture.
5. **Static visual content**: the frame at the moment before the action starts.

It also applies cleanup:

- Removes non-visual content such as audio, voice-over, and broadcast.
- Truncates at motion cues (lighting up, driving in, turning around, looking up, etc.) to keep the first frame a static moment.
- Uses the empty-scene hint `empty scene, no people` when there are no people or visual anchors.
- Does not repeat neutral weather such as sunny, avoiding prompt stacking.

## Motion Prompt

`motion_prompt` describes only what happens after the first frame:

- Character actions and movement.
- Camera movement (push in, pull out, pan, track, follow).
- Rhythm and emotional changes.
- Identity and clothing constraints that must be maintained.

This way the first frame covers "who it looks like and where they are", while the motion prompt covers "what happens next".

## Output Fields

In `instructions.route_plan.adapted_packages[*]`:

| Field | Description |
| --- | --- |
| `mode` | Two-stage generation is enabled when this is `image_to_video` |
| `asset_ref` | First-frame asset reference; empty when unavailable |
| `image_prompt` | Text-to-image prompt for the first frame |
| `motion_prompt` | Action prompt for image-to-video |
| `first_frame_instruction` | First-frame instruction downstream can use directly |
| `camera_control` | Structured camera parameters, output when the target model supports them |

Fragment-level `mode` and `asset_ref` are visible in `FilmPlan.model_route_plan.routes[*]`.

## When It Is Enabled

Conditions for enabling image-to-video:

- The routing rule's `mode` is `image_to_video`.
- The target model capability declares `supports_image_to_video=true`.
- The fragment has a usable asset anchor or a buildable first-frame prompt.

The following cases degrade to text-to-video:

- The target model does not support image-to-video.
- The first-frame prompt cannot be built into a valid static image.
- The fragment duration or structure does not suit the two-stage approach.

When switching to text-to-video, `asset_ref`, `image_prompt`, `motion_prompt`, and `first_frame_instruction` are cleared, preventing downstream from misusing stale assets.

## Relationship with the Asset Plan

The first frame prefers asset anchors:

| Asset | Purpose |
| --- | --- |
| Character turnaround | Locks character identity and clothing |
| Scene still | Locks location, time, and lighting |
| Prop still | Locks the shape of key props |

Without assets, the first-frame prompt can still be generated independently, but consistency and controllability are reduced. It is recommended to backfill assets through [Asset Plan and Handoff](./asset-handoff.md) first, then run image-to-video.

## Example

```json
{
  "fragment_id": "frag_002",
  "target_model": "kling_3",
  "mode": "image_to_video",
  "asset_ref": "s3://bucket/assets/char_001_front.png",
  "image_prompt": "close-up shot, 25-year-old woman, white sweater, long black hair, cafe by the window, morning sunlight, cinematic style, static frame",
  "motion_prompt": "she slowly raises her head and looks out the window, subtle smile, gentle camera push-in",
  "first_frame_instruction": "使用提供的角色首帧图，保持人物身份、服装与咖啡馆光照一致；只生成抬头与微笑动作。",
  "duration": 5.0
}
```

## Downstream Execution Tips

1. First fetch the first frame by `asset_ref`; when unavailable, generate it with `image_prompt`.
2. Submit the first-frame image together with `motion_prompt` to the image-to-video model.
3. Keep `seed`, model, and resolution stable to reduce flicker between fragments.
4. Spot-check the first frame manually, especially character identity and text elements.
5. Do not exceed the `max_duration` declared in the target model's capabilities.

## Limitations

- The first frame only guarantees a consistent "opening image", not identity stability across the entire video.
- Text rendering still depends on the target model's capabilities; critical text is routed preferentially to models with stronger text rendering.
- Complex actions, multi-person interaction, and rapid camera movement may still require manual selection.
- The community edition does not provide first-frame quality scoring; this must be judged downstream or by a human.

## Notes and Recommendations

- The first frame only guarantees a consistent starting frame, not character identity stability across the whole video; critical identity depends on asset-anchor backfill and downstream spot checks.
- The two-stage flow is enabled only when the route `mode` is `image_to_video` and the target model declares `supports_image_to_video=true`; otherwise it degrades to text-to-video and clears the first-frame fields.
- The first-frame prompt is truncated at action cues and strips audio, voice-over, and other non-visual content, so fragment descriptions should provide a depictable static frame before the action begins.
- Fragment duration must not exceed `max_duration` declared in the target model capabilities; text rendering quality still depends on the target model.
- The community edition provides no first-frame quality scoring; first-frame and motion results need downstream or human review.

## Related Implementation

- First-frame construction: `providers/model_adapter/first_frame_builder.py`
- Routing adaptation: `providers/model_adapter/model_router.py`
- Asset models: `providers/assets/asset_models.py`
