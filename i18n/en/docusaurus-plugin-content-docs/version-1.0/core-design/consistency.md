---
title: "Consistency and Quality"
sidebar_label: "Consistency and Quality"
description: "Quality gates, six classes of continuity checks, the repair loop, and report fields in PenShot 1.0."
keywords: ["quality review","continuity","consistency contract","repair loop","QualityReport","Continuity"]
sidebar_position: 4
---

Consistency is not a one-time validation but a constraint that runs through shots, fragments, prompts, and downstream assets. 1.0 enforces it with two mechanisms: the **quality gate** finds structural problems, and **continuity checks** handle cross-fragment transitions, sending fixable issues back to the stage they came from.

## Use Cases

- When you need to judge structural issues after planning, inspect the quality gate score and verdict from `audit_quality`.
- When you need to check character, scene, action, style, time, and prop continuity across fragments, inspect the `continuity_check` results.
- When repairable issues must be fixed at their source stage, rely on the repair loop to send them back to the shot, fragment, or prompt stage.
- When tuning policy based on issues, refer to the tuning suggestions to adjust `max_fragment_duration`, `prompt_length_min`, and similar parameters.

## Quality Gate

Quality review runs in the `audit_quality` node. Its input is the prompt and fragment sequence, and its output is scores, status, and violations.

### Review Dimensions

| Dimension | Checked Content |
| --- | --- |
| Scene | Missing scenes, insufficient count, missing description, invalid location |
| Character | Missing characters, missing description, duplicates, inconsistency, not appearing in shots |
| Dialogue | Missing dialogue, missing character, missing emotion annotation |
| Action | Insufficient action extraction, missing description, broken action continuity |
| Duration | Too short, too long, uneven distribution, mismatch with shots |
| Prompt | Missing, empty, too long, too short, truncated, missing visual/action/emotion description |
| Negative prompt | Missing or insufficient |
| Audio | Missing, too short, duration mismatch, invalid timbre |
| Style | Inconsistent or invalid |
| Shot | Missing, abnormal count, description too short, single/repeated/mismatched type |
| Fragment | Missing, abnormal count, time overlap or gap |

### Status and Scores

| Status | Meaning |
| --- | --- |
| `passed` | Fully passed |
| `minor_issues` | Minor issues, usually safe to continue |
| `moderate_issues` | Moderate issues, adjustment needed |
| `major_issues` | Major issues, reprocessing needed |
| `critical_issues` | Critical issues, may require human intervention |
| `failed` | Review failed |
| `needs_human` | Human decision required |
| `needs_review` | Review required |

The score is a weighted result between 0 and 100. Decisions depend not only on status but also on the score:

- `failed` but score ≥ 80: treated as safe to continue.
- `failed` with a score of 60–80: retry first.
- For moderate issues, if all of them are marked as having "no automatic repair strategy", the system records them and continues, so the same issue does not exhaust the loop.

### LLM Review

- Setting `enable_llm=True` enables LLM review enhancement.
- When LLM output is unstable or the call fails, rule-based review results remain valid.
- LLM review does not replace structural validation; contract validation remains the final authority.

## Continuity Checks

Continuity checks run in the `continuity_check` node and cover six classes of problems.

### 1. Character Continuity

- Whether character appearance anchors (hairstyle, clothing, age, accessories, etc.) stay consistent across fragments.
- Whether a character is missing from fragments where they should appear.
- Whether the same character's title, gender, and identity drift.

### 2. Scene Continuity

- Whether scene location, time, weather, and lighting match the parsing result.
- Whether scene changes are missing transitions or jump abruptly.
- Whether scene IDs and their references in shots and fragments are consistent.

### 3. Action Continuity

- Whether actions are cut off or duplicated.
- Whether the direction, posture, and rhythm of the same action connect across fragments.
- Whether hold / release prop actions appear in pairs.

### 4. Style Continuity

- Whether the global style, color palette, and camera language drift.
- Whether the style description in fragment prompts conflicts with `style_profile`.
- Whether any fragment omits the style anchor.

### 5. Time Continuity

- Whether fragment start times are contiguous.
- Whether shot and fragment durations match.
- Whether overlaps, gaps, or out-of-order sequences exist.

### 6. Prop Continuity

- Whether props exist in the fragments where they should appear.
- Whether a prop's color, material, and shape stay consistent.
- Whether props incorrectly appear or disappear out of nowhere.

## Repair Loop

<div class="mermaid">flowchart LR
    A[continuity_check] --&gt; B{Any issues?}
    B --&gt;|None| C[loop_check]
    B --&gt;|Fixable| D[Generate repair parameters]
    D --&gt; E{Source stage}
    E --&gt;|Shot| F[segment_shot]
    E --&gt;|Fragment| G[split_video]
    E --&gt;|Prompt| H[convert_prompt]
    F --&gt; A
    G --&gt; A
    H --&gt; A
    B --&gt;|Severe/exhausted| I[human_intervention]
    B --&gt;|Not auto-fixable| C</div>

Key behaviors:

- Repair parameters include the issue type, target entity, suggested action, and source stage.
- After repair, execution returns to the **stage the issue came from**, rather than rerunning the whole pipeline.
- Continuity repair runs at most 3 times; once exhausted, the issue is escalated to a human or execution continues, depending on severity.
- When only structural issues remain (for example, the script itself lacks a transition), the system logs a warning and continues without blocking output.
- The appearance baseline is valid only within the current round's fragment sequence, avoiding false comparisons across rounds.

## Consistency Contract

The consistency contract is a lightweight constraint shared by shots and fragments:

| Content | Purpose |
| --- | --- |
| Character appearance scenes | Determine whether characters are continuous and whether gaps exist |
| Appearance anchors | Constrain clothing, hairstyle, accessories, etc. |
| Scene anchors | Constrain location, time, weather |
| Prop anchors | Constrain prop appearance and state |

Characters in the contract must match the parsing result. If shot planning finds that a shot's main character is not in the contract, it registers the character first and then rechecks, avoiding a pointless rerun of the LLM.

## Report Fields

`FilmPlan.continuity`:

| Field | Description |
| --- | --- |
| `score` | Continuity score from 0 to 100 |
| `character_states` | Character state snapshot |
| `scene_states` | Scene state snapshot |
| `issues` | Issue list, including type, severity, entity references, and description |

`FilmPlan.quality_report`:

| Field | Description |
| --- | --- |
| `report_id` / `script_id` | Report identifier and script reference |
| `generated_at` | Generation time |
| `overall_score` | Overall score |
| `verdict` | `PASS` / `WARN` / `FAIL` / `INCONCLUSIVE` |
| `dimensions` | Per-dimension scores for structure, completeness, consistency, efficiency, etc. |
| `findings` | Findings, including code, severity, message |

## Tuning Suggestions

| Symptom | Adjustment |
| --- | --- |
| Fragments are frequently too long | Lower `max_fragment_duration`, or raise the sensitivity of the split threshold |
| Prompts are frequently too short | Raise `prompt_length_min` and add scene and action descriptions |
| Characters are frequently inconsistent | Improve character descriptions and appearance anchors, and reduce ambiguous titles |
| Continuity repair repeats | Check whether scene changes in the script lack transitions, or lower expectations for automatic repair |
| The review loop is exhausted | Distinguish "auto-fixable" from "structural" issues, and avoid repeatedly retrying structural problems |

## Notes and Recommendations

- Continuity checks and quality review both depend on stable character, scene and prop anchors; the more specific the script descriptions, the fewer false positives and repeated repairs.
- Fix root causes first (add descriptions, fill scene transitions) rather than only raising the loop limit; structural issues will not disappear through retries.
- Distinguish "auto-fixable" from "structural" issues to avoid exhausting the review loop on structural problems.
- Rule-based review and continuity checks do not depend on an LLM and are reproducible; when LLM enhancement fails the rule results still stand, so do not fail the task on that basis.
- When adjusting fragment duration and prompt length thresholds in `policy`, watch the dimension scores in the quality report at the same time.

## Related Implementation

- Quality review: `agents/quality_validator/`
- Continuity checks: `agents/quality_validator/continuity/`
- Consistency contract: `consistency_contract.py`
- Repair parameter generation: `continuity_repair_generator.py`
