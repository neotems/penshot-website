---
title: "End-to-End Example"
sidebar_label: "End-to-End Example"
description: "Run PenShot 1.0 on a 30-second script: input, synchronous call, FilmPlan excerpt, and a field-by-field reading."
keywords: ["end-to-end example","FilmPlan example","storyboard output","fragment","prompt","model routing"]
sidebar_position: 3
---

This page runs one full planning pass on a 30-second script and focuses on **what the output looks like** and how each field is consumed downstream.

## Input Script

```text
深夜，林然裹着毯子蜷在沙发上，手机屏幕亮起。
```

## Run One Planning Pass

```python
import penshot

film_plan = penshot.plan(
    "深夜，林然裹着毯子蜷在沙发上，手机屏幕亮起。",
    policy={"max_fragment_duration": 5.0, "language": "zh"},
)

print(film_plan.status)  # READY
```

## Output Excerpt

```json
{
  "schema": "penshot.film_plan",
  "schema_version": "1.0",
  "status": "READY",
  "script": { "script_id": "script_01J...", "language": "zh-CN" },
  "scenes": [
    { "scene_id": "scene_001", "name": "城市公寓客厅", "time_of_day": "night" }
  ],
  "shots": [
    {
      "shot_id": "shot_001",
      "shot_number": 1,
      "duration_seconds": 4.63,
      "shot_type": "wide",
      "character_ids": ["elem_001"]
    }
  ],
  "fragments": [
    {
      "fragment_id": "fragment_001",
      "source_shot_id": "shot_001",
      "start_seconds": 0,
      "duration_seconds": 2.5,
      "segment_index": 1,
      "total_segments": 2,
      "main_character": "elem_001"
    }
  ],
  "prompts": [
    {
      "prompt_id": "prompt_001",
      "target_type": "video",
      "target_id": "fragment_001",
      "content": "wide shot, late night apartment, woman wrapped in a blanket, subtle screen light",
      "negative_prompt": "bright lighting, cartoon style, blurry details"
    }
  ],
  "model_route_plan": {
    "routes": [
      {
        "target_id": "fragment_001",
        "model": "video-model-v1",
        "parameters": { "aspect_ratio": "16:9" }
      }
    ]
  },
  "quality_report": { "overall_score": 95, "verdict": "PASS", "findings": [] },
  "continuity": { "score": 95, "issues": [] }
}
```

The full field list lives in [Shared Contracts](../core-design/contracts.md); only the backbone is shown here.

## How to Read It

| Field | Meaning | Downstream use |
| --- | --- | --- |
| `shots` | Narrative shots with shot type, duration, and camera | Human review of pacing and coverage |
| `fragments` | The smallest generation unit, cut to the model duration limit | One fragment maps to one video generation request |
| `prompts` | Fragment-level positive and negative prompts; `target_id` points at the fragment | Send directly to the video model |
| `model_route_plan` | Fragment-to-model mapping with parameters | Decides which generation service to call |
| `quality_report` | Rule-based gate score and verdict | Decides whether a repair pass is needed |
| `continuity` | Character, scene, action, style, time, and prop checks | Repair from the source stage when issues exist |

## Three Common Questions

| Question | Answer |
| --- | --- |
| Why is a 4.63s shot still split into two fragments | The limit comes from `max_fragment_duration` plus target model capability; splits land on action or semantic boundaries |
| Why are prompts in English | Video models usually accept English prompts; `language` only affects parsing and narrative output |
| Why is `assets` missing images | The community edition emits declarative asset plans by default; static anchors require explicitly enabling text-to-image |

## Other Entry Points

```bash
penshot breakdown "深夜，林然裹着毯子蜷在沙发上，手机屏幕亮起。" --sync -o out.json
```

```bash
curl -X POST http://localhost:8000/api/v1/storyboard/sync \
  -H "Content-Type: application/json" \
  -d '{"script": "深夜，林然裹着毯子蜷在沙发上，手机屏幕亮起。", "language": "zh"}'
```

See [Choosing an Entry Point](./entry-guide.md) for the trade-offs.

## Next Steps

- [Shared Contracts](../core-design/contracts.md): field-level constraints and validation
- [Model Routing](../advanced/model-routing.md): why this model was selected
- [Window Planning](../advanced/window-planning.md): splitting scripts that exceed one context
