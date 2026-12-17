---
title: "Shared Contract"
sidebar_label: "Shared Contract"
description: "The structure, required fields, timeline semantics, reference integrity, and two-level validation rules of FilmPlan 1.0."
keywords: ["FilmPlan","shared contract","JSON Schema","production semantic validation","timeline","extensions"]
sidebar_position: 2
---

`FilmPlan` is PenShot's single delivery contract for downstream consumers. Every entry point—synchronous SDK, async tasks, REST, MCP—ultimately produces the same structure. The 1.0 contract version is `schema_version: "1.0"`, independent of the package version.

## Use Cases

- When downstream needs to parse storyboard results in a unified structure, use `FilmPlan` 1.0 as the single delivery contract.
- When you need to validate field-level constraints and referential integrity, use schema validation and production semantic validation.
- When extending the contract, write additional data into the `extensions` namespace instead of adding core fields.
- When modifying the contract, follow the "snapshot → generated bindings → contract tests → docs" flow.

## Top-level structure

| Field | Type | Description |
| --- | --- | --- |
| `schema` | `"penshot.film_plan"` | Fixed contract identifier |
| `schema_version` | `"1.0"` | Structure version |
| `plan_id` | string | Plan identifier |
| `revision` | int ≥ 1 | Monotonically increasing revision number within the same `plan_id` |
| `timeline_origin` | datetime | UTC origin of the timeline |
| `project_id` | string \| null | Optional platform project association |
| `status` | `DRAFT` / `READY` / `NEEDS_MANUAL` / `FAILED` | Plan status |
| `script` | `Script` | Original screenplay; the full text must be preserved |
| `storyboard` | `Storyboard` | Storyboard and sequence registry |
| `characters` | `Character[]` | Characters |
| `scenes` | `Scene[]` | Scenes |
| `shots` | `Shot[]` | Shots |
| `fragments` | `Fragment[]` | Independently generatable fragments |
| `prompts` | `Prompt[]` | Prompts |
| `assets` | `ResourceReference[]` | Resource references; contains no binaries or credentials |
| `style_profile` | `StyleProfile` | Global style |
| `story_analysis` | `StoryAnalysis` | Analysis of theme, genre, character arcs, and more |
| `audio_plan` | `AudioPlan` | Audio tracks and intent |
| `model_route_plan` | `ModelRoutePlan` | Mapping from fragments to target models |
| `continuity` | `Continuity` | Continuity score, status, and issues |
| `quality_report` | `QualityReport` | Quality scores, verdict, and findings |
| `provenance` | `Provenance` | Source, producer, and tool versions |
| `extensions` | object | Namespaced extensions; core fields must not be moved into it |

All models set `extra: forbid`. Undeclared fields are rejected, and extensions can only be written to `extensions`.

## Key substructures

### Script

| Field | Description |
| --- | --- |
| `script_id` | Unique within the whole plan |
| `title` | Title |
| `content` | Original text; must not be overwritten with a summary |
| `format` | For example `plain_text` |
| `language` | `zh` / `en`, etc. |
| `metadata` | Additional information |
| `created_at` / `updated_at` | Timestamps |

### Shot

| Field | Description |
| --- | --- |
| `shot_id` | Unique |
| `storyboard_id` | Must equal `storyboard.storyboard_id` |
| `sequence_id` | Must already be registered in `storyboard.sequence_ids` |
| `scene_id` | Must reference an existing scene |
| `shot_number` | Starts from 1 |
| `duration_seconds` | Greater than 0 |
| `shot_type` | One of seven enum values, such as `medium` or `close_up` |
| `camera` / `action` / `visual_description` | Optional structured description |
| `character_ids` / `prop_ids` / `prompt_ids` | Optional reference lists |

### Fragment

| Field | Description |
| --- | --- |
| `schema` / `schema_version` | Fixed as `penshot.fragment` / `1.0` |
| `fragment_id` | Unique |
| `shot_id` / `source_shot_id` | Both point to the source shot |
| `scene_id` | Must match the scene of the source shot |
| `start_time` | Must equal `timeline_origin + start_seconds` |
| `start_seconds` | Second offset relative to the timeline origin |
| `duration_seconds` | Greater than 0; the upper bound is determined by the target model's capabilities |
| `description` | Fragment description |
| `shot_type` | Enum consistent with the shot |
| `main_character` | Main character ID, or `null` |
| `segment_index` | Consecutive and increasing from 1 |
| `total_segments` | Must equal the actual number of fragments for that shot |
| `provenance` | Producer, generation time, and source shot revision number |

### Prompt

| Field | Description |
| --- | --- |
| `prompt_id` | Unique |
| `target_type` | `general` / `video` / `image` / `character` / `scene` |
| `target_id` | ID of the target entity; a video prompt must point to an existing fragment |
| `content` | Positive prompt |
| `negative_prompt` | Negative prompt |
| `parameters` | Model, duration, seed, camera, and other parameters |
| `language` / `metadata` | Optional |

## Timeline semantics

`FilmPlan` provides both absolute time and numeric offsets:

```text
fragment.start_time    = timeline_origin + start_seconds
fragment.start_seconds = seconds relative to the origin
fragment.duration_seconds = fragment duration
```

Constraints:

- Fragments with the same `source_shot_id` must be numbered consecutively from 1 by `segment_index`.
- `total_segments` must equal the actual number of fragments for that shot.
- After sorting all fragments by `start_seconds`, they must be contiguous end to end, with no overlaps or gaps.
- Sensitive time comparisons use a `1e-9` tolerance to avoid false positives from floating-point error.

## Validation flow

There is a gate both before and after output:

<div class="mermaid">flowchart LR
    A[Assemble FilmPlan] --&gt; B[JSON Schema validation]
    B --&gt; C[Production semantic validation]
    C --&gt; D[Pro extension validation]
    D --&gt; E[Return or persist]</div>

### 1. JSON Schema validation

- Generates JSON Schema from the shared contract snapshot.
- Validates field types, enums, lengths, formats, and required fields.
- Errors are sorted by stable paths for easier localization.

### 2. Production semantic validation

Once the structure is legal, cross-entity relationships are checked further:

- `storyboard.script_id`, `characters[*].script_id`, `scenes[*].script_id`, and `quality_report.script_id` must match `script.script_id`.
- The scenes, sequences, characters, and prompts referenced by shots must exist.
- The source shot, scene, and main character of fragments must exist.
- Fragment indices must be consecutive, `total_segments` must be correct, and the timeline must be continuous.
- References in `style_profile.reference_asset_ids` and `story_analysis.character_arcs` must exist.
- Duplicate stable identifiers are rejected.

### 3. Pro extension validation

`extensions["penshot.pro"]` may only contain project, session, and input version references, and nested references are validated to belong to the same project and session. Other extension namespaces are constrained by their providers.

## Contract snapshots and code generation

- Snapshots are located in `core/contracts/shared/snapshots/`.
- Pydantic bindings are generated by `tools/sync_contracts.py`, which depends on `datamodel-code-generator` (`penshot[codegen]`).
- The recommended order when changing the contract: update the snapshot → regenerate bindings → run contract tests → update the documentation.

## Extension namespaces

Namespaces already used by 1.0:

| Namespace | Contents |
| --- | --- |
| `penshot.workflow` | Orchestration information such as `task_id` and `domain_schema` |
| `penshot.splitter` | Fragment splitting statistics |
| `penshot.pro` | Pro edition project/session/input version references |

Plugin-defined extensions should use a reverse domain name or the `penshot.plugins.<plugin_id>` form to avoid conflicts.

## Minimal example

The following example omits some nested details; the contract snapshot is the source of truth for the complete fields:

```json
{
  "schema": "penshot.film_plan",
  "schema_version": "1.0",
  "plan_id": "plan_script_001",
  "revision": 1,
  "timeline_origin": "2026-12-13T06:00:00Z",
  "status": "READY",
  "script": {
    "script_id": "script_001",
    "title": "雨夜来电",
    "content": "深夜，林然裹着毯子蜷在沙发上，手机屏幕亮起。",
    "format": "plain_text",
    "language": "zh",
    "metadata": {},
    "created_at": "2026-12-13T06:00:00Z",
    "updated_at": "2026-12-13T06:00:00Z"
  },
  "storyboard": {
    "storyboard_id": "storyboard_script_001",
    "script_id": "script_001",
    "sequence_ids": ["sequence_001"],
    "total_duration_seconds": 5.0,
    "metadata": {}
  },
  "characters": [],
  "scenes": [],
  "shots": [],
  "fragments": [],
  "prompts": [],
  "assets": [],
  "style_profile": {
    "style_id": "style_default",
    "name": "默认电影风格",
    "description": "保持角色、场景与视觉风格一致。",
    "reference_asset_ids": []
  },
  "story_analysis": {
    "logline": "深夜来电打破平静。",
    "genres": [],
    "themes": [],
    "character_arcs": [],
    "narrative_beats": []
  },
  "audio_plan": {"total_duration_seconds": 5.0, "tracks": []},
  "model_route_plan": {"routes": []},
  "continuity": {
    "score": 100.0,
    "character_states": [],
    "scene_states": [],
    "issues": []
  },
  "quality_report": {
    "report_id": "quality_script_001",
    "script_id": "script_001",
    "generated_at": "2026-12-13T06:00:00Z",
    "overall_score": 100.0,
    "verdict": "PASS",
    "dimensions": {},
    "findings": []
  },
  "provenance": {
    "source_kind": "SCRIPT",
    "producer": "penshot-community",
    "generated_at": "2026-12-13T06:00:00Z",
    "source_script_ids": ["script_001"],
    "input_artifact_ids": [],
    "tool_versions": {"penshot": "1.0.0"}
  },
  "extensions": {}
}
```

## Notes and Recommendations

- All models use `extra: forbid`; new fields can only go into `extensions`, and core fields must not be moved into the extension namespace.
- To change the contract, follow update snapshot → generate bindings → run contract tests → update docs; do not edit generated files by hand.
- Fragments must be contiguous after sorting by `start_seconds`, with a `1e-9` tolerance for time comparison; keep custom validation consistent.
- Referential integrity covers scripts, storyboards, shots, fragments, prompts, and extension references; duplicate stable identifiers are rejected.
- Plugin extensions should use reverse-domain names or `penshot.plugins.<plugin_id>` to avoid conflicts with `penshot.workflow` / `penshot.splitter`.

## Related implementation

- Binding models: `core/contracts/shared/generated.py`
- Validation entry: `core/validation/validation.py`
- Semantic rules: `_production_semantics`
- Pro extensions: `core/domain/pro_context.py`
