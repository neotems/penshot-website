---
title: "Workflow Nodes"
sidebar_label: "Workflow Nodes"
description: "The 12 nodes, conditional edges, decision states, loops, and retry limits of the PenShot 1.0 LangGraph orchestration."
keywords: ["LangGraph","workflow nodes","conditional edges","rollback","loop guards","human intervention"]
sidebar_position: 3
---

The LangGraph workflow consists of **12 nodes**: 8 business nodes, 3 control nodes (human, error, loop), and 1 output node. Nodes are routed through the `PipelineState` returned by decision functions or by node name.

## Use Cases

- When you need to understand the execution order and conditional edges of the LangGraph workflow from `parse_script` to `generate_output`, see the graph structure.
- When investigating why a node retried, repaired, or escalated to a human, check that node decision table.
- When adjusting loop and retry limits, refer to each node limits and the global loop limit.
- When adding or replacing node behavior, combine `StageFactoryPort` with the workflow support components.

## Graph structure

<div class="mermaid">flowchart LR
    P[parse_script] --&gt; A[generate_assets]
    A --&gt; S[segment_shot]
    S --&gt; V[split_video]
    V --&gt; C[convert_prompt]
    C --&gt; R[route_model]
    R --&gt; Q[audit_quality]
    Q --&gt; K[continuity_check]
    K --&gt; L[loop_check]
    L --&gt; O[generate_output]
    Q -. repair/retry .-&gt; S
    Q -. retry .-&gt; C
    K -. by source stage .-&gt; S
    K -. by source stage .-&gt; V
    K -. by source stage .-&gt; C
    S -. failure .-&gt; E[error_handler]
    Q -. failure .-&gt; E
    E -. human .-&gt; H[human_intervention]
    H -. continue/retry/repair .-&gt; S
    O --&gt; END[(END)]</div>

## Business nodes

### 1. `parse_script`: screenplay parsing

**Input**: raw screenplay text, language, `ShotConfig`.

**Processing**:

- Identifies the screenplay format (natural language, standard screenplay, existing storyboard, etc.).
- Prefers LLM parsing; automatically degrades to rule-based parsing when the LLM fails or is unavailable.
- The parsing output includes scenes, characters, dialogue, action elements, weather, audio context, and more.
- The parsing result is written to the local screenplay knowledge base (failures only raise warnings and do not block the main flow).

**Decisions**:

| Situation | Decision |
| --- | --- |
| The result exists and is valid, with at least 1 scene | `SUCCESS` |
| Empty / invalid / no scenes, and stage retries remain | `NEEDS_RETRY` |
| Same as above but retries are exhausted | `NEEDS_HUMAN` |

### 2. `generate_assets`: asset anchors

**Processing**:

- Generates declarative asset plans and prompts for characters, scenes, and props based on the parsing result.
- By default only outputs prompts and does not call image generation APIs.
- When text-to-image configuration is explicitly enabled, generates static asset anchors and persists them.

**Decisions**:

- Not enabled or partially failed: `VALID`; keep the prompts and continue without blocking the storyboard.
- Enabled but all failed: `VALID` and record a warning; the first frame downstream provides fallback.
- Missing parsing result: `FAILED`.

### 3. `segment_shot`: shot planning

**Processing**:

- Splits shots by narrative units, estimates durations, and applies duration enhancement.
- Validates the shot duration range (default `1.0s ~ 60.0s`).
- Validates that the main character of a shot belongs to the consistency contract; missing characters are registered and then re-checked.

**Decisions**:

- Fragments too short / too long: `NEEDS_RETRY` if retryable, otherwise `NEEDS_REPAIR`.
- Contract reference failure: retry or repair with repair parameters attached.
- No shots: `FAILED`.

### 4. `split_video`: fragment splitting

**Processing**:

- Splits shots into fragments that do not exceed the target duration (default 5 seconds).
- Supports rule-based splitting and AI splitting; degrades to rule-based splitting when AI is unavailable.
- Writes the fragment index, total count, time offset, and source shot revision number.

**Decisions**:

- Fragments too long, overlapping, or with non-consecutive indices: retry or repair.
- No fragments: `FAILED`.

### 5. `convert_prompt`: prompt generation

**Processing**:

- Generates a positive prompt, negative prompt, audio intent, and generation parameters for each fragment.
- Injects style, continuity anchors, and template recall results.
- Adapts prompt length and structure to the target model.

**Decisions**:

- Empty, too short, or too long prompts: retry or repair.
- Returns `VALID` when it passes, then proceeds to model routing.

### 6. `route_model`: model routing

**Processing**:

- Extracts fragment features (key text, action complexity, consistency requirements, style, duration, first/last frame requirements).
- Matches the target model and generation mode (text-to-video / image-to-video) by rule priority.
- Generates first-frame, motion, and first-frame instruction fields for image-to-video.

**Decisions**:

- Routing is a deterministic step; failures only raise warnings and continue without blocking the main flow.
- `FAILED` when the prompt is empty.

### 7. `audit_quality`: quality audit

**Processing**:

- Rule-based auditing covers dimensions such as scenes, characters, dialogue, action, duration, prompts, audio, style, shots, fragments, and continuity.
- Optional LLM audit enhancement.
- Produces `QualityReport`-style scores, status, and violations.

**Decision mapping**:

| Audit status | Decision |
| --- | --- |
| `PASSED` | `SUCCESS` |
| `MINOR_ISSUES` (≤ 3 items) | `VALID` |
| `MINOR_ISSUES` (> 3 items) | `NEEDS_REPAIR` |
| `MODERATE_ISSUES` / `MAJOR_ISSUES` | `NEEDS_REPAIR`; if no automatic strategy exists, record and continue |
| `CRITICAL_ISSUES` | `NEEDS_RETRY` if retryable, otherwise `NEEDS_HUMAN` |
| `FAILED` with score ≥ 80 | `VALID` |
| `FAILED` with score 60–80 | `NEEDS_RETRY` if retryable |
| `NEEDS_HUMAN` | `NEEDS_HUMAN`; in `auto` mode it is converted to a retry |

### 8. `continuity_check`: continuity check

**Processing**:

- Six categories of checks: character, scene, action, style, time, and prop.
- Generates repair parameters and determines the repairable source stage.
- Maintains a cross-round appearance baseline to avoid incorrectly comparing the first fragment of this round with the last fragment of the previous round.

**Decisions**:

- No issues: `SUCCESS`.
- Repair parameters prepared: directly returns the name of the source stage node (for example `segment_shot`) and returns upstream for repair.
- Severe issues or repair retries exhausted: `NEEDS_HUMAN`.
- Only structural issues that cannot be repaired automatically remain: `VALID` and record a warning.

## Control nodes

### 9. `human_intervention`: human intervention

- Supports three modes: `interactive` (console), `callback` (callback), and `auto` (automatic decision).
- The default wait timeout is 300 seconds; on timeout it is treated as `CONTINUE`.
- Decision set: `CONTINUE`, `APPROVE`, `RETRY`, `REPAIR`, `ESCALATE`, `ABORT`, `EDIT_ASSET`.
- `ABORT` is a terminal state; `EDIT_ASSET` returns to the asset generation node to rebuild the plan and does not count against the human node's loop count.
- Async tasks use a pause/resume protocol; REST submits decisions through the approval endpoint.

### 10. `error_handler`: error handling

- Aggregates error messages and classifies them by type (data, loop, model, timeout, etc.).
- Chooses retry, repair, human intervention, or abort based on recoverability.
- Retries use delays and backoff to avoid amplifying transient failures.
- Consecutive failures are escalated to human intervention instead of retrying indefinitely.

### 11. `loop_check`: loop check

- Checks whether the global loop limit is exceeded and emits an early warning at 80%.
- Advances to the next business node based on the current stage.
- The global loop limit is `max_total_loops × 2`, which is `20 × 2 = 40` by default.

### 12. `generate_output`: result consolidation

- Assembles the `FilmPlan`, writing characters, scenes, shots, fragments, prompts, routing, quality, continuity, provenance, and extensions.
- Runs contract validation; on failure, proceeds to error handling.
- Outputs compatibility views: `film_plan`, `script_analysis`, `shot_sequence`, `fragment_sequence`, `instructions`, `audit_report`, `asset_plan`, and others.
- Advances the stage to `END`.

## Decision states

| State | Meaning | Typical routing |
| --- | --- | --- |
| `SUCCESS` | Fully successful | Next node |
| `VALID` | Minor issues but can continue | Next node |
| `NEEDS_REPAIR` | Repair required | Source stage or repair node |
| `NEEDS_RETRY` | Retry required | Current node |
| `NEEDS_ASSET_EDIT` | Asset edited by a human | Asset generation node |
| `FAILED` | Failed | Error handling |
| `ABORT` | Aborted | End |

## Loop and retry limits

| Node | Node loop limit | Stage retry limit |
| --- | --- | --- |
| `parse_script` | 3 | 3 |
| `generate_assets` | 2 | 2 |
| `segment_shot` | 5 | 3 |
| `split_video` | 5 | 3 |
| `convert_prompt` | 5 | 3 |
| `route_model` | 5 | 2 |
| `audit_quality` | 3 | 2 |
| `continuity_check` | 5 | 2 |
| `error_handler` | 5 | — |
| `human_intervention` | 2 | — |

- When a node exceeds its limit, the shot and fragment nodes switch to human intervention, while other nodes switch to error handling.
- When the global loop exceeds its limit, the result is `FAILED` directly.
- Continuity repair has an additional limit of 3 repair retries.

## Notes and Recommendations

- Loop and retry limits differ per node; when tuning, refer to the Loop and retry limits table rather than raising them globally.
- `route_model` is a deterministic step; failures only warn and continue, but an empty prompt causes `FAILED`, so ensure prompts are non-empty upstream.
- Quality audit and continuity check are the entry points of the repair loop; the `NEEDS_REPAIR` / `NEEDS_HUMAN` thresholds directly determine rerun cost.
- The global loop limit is `max_total_loops × 2`, with a warning at 80%; do not bypass `loop_check` to stack loops on your own.
- The human, error, and loop control nodes handle convergence; when a node exceeds its limit, shot / fragment nodes escalate to human and the rest go to error handling.

## Related implementation

- Graph construction and conditional edges: `engine/community/workflow/workflow_pipeline.py`
- Node implementations: `engine/community/workflow/workflow_nodes.py`
- Decision rules: `engine/community/workflow/workflow_decision.py`
- State structures: `engine/community/workflow/workflow_state_types.py`
