---
title: "Domain Model and Vocabulary"
sidebar_label: "Domain Model and Vocabulary"
description: "The framework-agnostic domain layer of PenShot 1.0: planning policies, windows, stages, task states, and workflow vocabulary."
keywords: ["domain model","PlanningPolicy","SceneRange","PlanStage","PipelineState","TaskStatus","workflow vocabulary"]
sidebar_position: 3
---

`core/domain` is the most stable layer in 1.0: it does not depend on LangGraph, FastAPI, NeoTask, or any agent implementation, and only defines the policies, value objects, stages, task states, and workflow vocabulary required for planning. It is referenced by `agents`, `harness`, `engine`, and `adapters`.

## Use Cases

- When callers need to understand or pass planning parameters, use `PlanningPolicy` and `PlanningRequest`.
- When you need to slice a long script by scene index, use the `SceneRange` value object.
- When reporting task progress or referencing stage order, use `PlanStage` and `STAGE_SPECS`.
- When sharing task states or workflow vocabulary across layers, use the framework-independent enums in `core/domain`.

## Planning policy

`PlanningPolicy` is the only set of planning parameters that external callers need to understand.

| Field | Default | Constraint | Purpose |
| --- | --- | --- | --- |
| `max_fragment_duration` | `5.0` | ≥ `min_fragment_duration` | Maximum fragment duration in seconds |
| `min_fragment_duration` | `1.0` | > 0 | Minimum fragment duration in seconds |
| `duration_split_threshold` | `5.5` | — | Splitting is triggered beyond this duration |
| `prompt_length_min` | `20` | ≥ 0 | Minimum prompt length |
| `prompt_length_max` | `200` | ≥ `prompt_length_min` | Maximum prompt length |
| `max_total_loops` | `20` | ≥ 0 | Global loop base; the graph limit is twice this value |
| `workflow_timeout` | `1800` | > 0 | Workflow timeout (seconds) |
| `language` | `None` | `zh` / `en` | Output language |

Constraint validation runs immediately at construction time; an illegal combination raises `ValueError` right away instead of failing during execution.

## Planning request

`PlanningRequest` is the unified input of `PlanningEngine`:

| Field | Description |
| --- | --- |
| `script` | Script text |
| `policy` | `PlanningPolicy`, default values |
| `metadata` | Business information such as `script_id` and `task_id` |
| `scene_range` | Window planning |
| `continuity_context` | Cross-round continuity context |
| `asset_manifest` | Downstream asset backfill |

## Window value object

`SceneRange` describes a window sliced by scene index:

| Field | Default | Description |
| --- | --- | --- |
| `start_index` | `0` | Start scene index (inclusive) |
| `end_index` | `None` | End index (exclusive); empty means through the end |
| `id_prefix` | `""` | Shot/fragment ID prefix, at most 16 characters |
| `source_digest` | `""` | Source script digest |

Indices are based on the scene list parsed from the whole script. For the runtime behavior of windows, see [Window planning](../advanced/window-planning.md).

## Stages

`PlanStage` serves two purposes at once:

1. Task progress reporting (`code`, `name`, `progress`).
2. The single source of stage order and business semantics.

| Stage | Progress | Description |
| --- | --- | --- |
| `parsing_start` | 0 | Start parsing |
| `parsing_script` | 10 | Parse the script |
| `parsing_complete` | 15 | Parsing complete |
| `segment_start` | 15 | Start shot segmentation |
| `segmenting` | 25 | Segment shots |
| `segment_complete` | 30 | Shots complete |
| `split_start` | 30 | Start fragment splitting |
| `splitting` | 45 | Fragment splitting |
| `split_complete` | 50 | Fragments complete |
| `convert_start` | 50 | Start prompt conversion |
| `converting` | 65 | Prompt conversion |
| `convert_complete` | 70 | Prompts complete |
| `audit_start` | 70 | Start quality audit |
| `auditing` | 80 | Quality audit |
| `audit_complete` | 85 | Audit complete |
| `continuity_start` | 85 | Start continuity check |
| `continuity_checking` | 92 | Continuity check |
| `continuity_complete` | 95 | Continuity complete |
| `output_start` | 95 | Start output |
| `output_generating` | 98 | Generate output |
| `complete` | 100 | Complete |

`STAGE_SPECS` maps stages to capability IDs and Stage names for plugin capability negotiation; `PlanStage` is only responsible for presentation and ordering.

## Workflow vocabulary

The three enums are pure vocabularies shared across layers, preventing `agents` and `harness` from depending on `engine.community` in reverse.

### `PipelineNode`

| Category | Nodes |
| --- | --- |
| Core processing | `parse_script`, `generate_assets`, `segment_shot`, `split_video`, `convert_prompt`, `route_model`, `audit_quality`, `continuity_check` |
| Repair and special | `human_intervention`, `error_handler`, `loop_check` |
| Output | `generate_output`, `end` |

The graph actually contains the first 12 nodes; `end` is a terminal marker.

### `PipelineState`

| State | Meaning |
| --- | --- |
| `success` | Fully successful |
| `valid` | Minor issues but can continue |
| `needs_repair` | Repair required (merges adjust, repair, and optimize) |
| `needs_retry` | Retry required |
| `needs_human` | Human required |
| `needs_asset_edit` | Asset already edited by a human |
| `failed` | Failed |
| `abort` | Aborted |

### `AgentStage`

Describes the business-semantic values of business stages, such as `parsed`, `assets_generated`, `segmented`, `split`, `converted`, `audited`, `continuity_check`, and `completed`, as well as the control nodes `error_handler`, `human_intervention`, and `final_output`.

## Task states

| Enum | Value | Description |
| --- | --- | --- |
| `TaskStatus.PENDING` | `pending` | Created but not scheduled |
| `SCHEDULED` | `scheduled` | Queued |
| `RUNNING` | `running` | Executing |
| `WAITING` | `waiting` | Waiting for a human |
| `SUCCESS` | `success` | Succeeded |
| `FAILED` | `failed` | Failed |
| `CANCELLED` | `cancelled` | Cancelled |
| `NOT_FOUND` | `not_found` | Does not exist |
| `TIMEOUT` | `timeout` | Timed out |
| `UNKNOWN` | `unknown` | Unknown |

`TaskPriority` uses integer priorities: `CRITICAL=0`, `HIGH=1`, `NORMAL=2`, `LOW=3`; lower values take precedence.

## Language and media

- `ShotLanguage` has only `zh` and `en`, and uses `ShotLanguage.from_string()` to handle case and empty values.
- The language is set once at the synchronous entry point; legacy Stages read it through the global language state.
- Media-related value objects (shot type, style, etc.) are defined in `core/domain/media.py` and do not depend on provider implementations.

## Constant library

`core/constants` centralizes cross-module constants to prevent magic numbers from scattering:

| File | Contents |
| --- | --- |
| `recall.py` | Template recall counts and injection limits |
| `continuity.py` | Continuity weights and severity levels |
| `storyboard.py` | Storyboard and fragment constraints |
| `prompt.py` | Prompt length and structure constants |
| `cache.py` | Cache TTLs and capacity |

New constants should go into the constant library first; keep local constants only when they are genuinely used within a single module.

## Boundary constraints

- `core` does not import `engine`, `agents`, `providers`, `harness`, or `adapters`.
- The vocabulary does not contain business implementations, only names and semantics.
- `PlanningPolicy` does not carry server-side infrastructure configuration; checkpoint directories, database connections, and similar settings belong to `ShotConfig`.
- Changes to the domain layer must be synchronized with contracts, documentation, and `tests/architecture`.

## Notes and Recommendations

- `PlanningPolicy` validates constraints on construction and immediately raises `ValueError`, so there is no need to repeat validation in business code.
- `PlanningPolicy` carries no infrastructure configuration; checkpoint directories, database connections, etc. belong in `ShotConfig`.
- `SceneRange` indexes are based on the parsed scene list of the whole script, and `id_prefix` must not exceed 16 characters.
- `core` does not depend on any implementation layer; domain changes must be synchronized with contracts, docs, and `tests/architecture`.
- Put new constants in `core/constants` first rather than scattering magic numbers across modules.

## Related implementation

- Policy and request: `core/domain/planning.py`
- Stages: `core/domain/plan_stages.py`
- Vocabulary: `core/domain/workflow_vocabulary.py`
- Task models: `core/domain/tasks.py`
- Language: `core/domain/shot_language.py`
