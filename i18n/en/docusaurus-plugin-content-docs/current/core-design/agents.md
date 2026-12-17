---
title: "Agent Layer"
sidebar_label: "Agent Layer"
description: "The responsibilities, dual LLM/rule implementations, fallback strategies, output models, and collaboration boundaries of the six business agents."
keywords: ["agents","agent","script parsing","shot planning","fragment splitting","prompt generation","quality audit","continuity"]
sidebar_position: 6
---

`agents` is responsible only for business capabilities, not for orchestration, tasks, persistence, or access. Each agent provides **two implementations, LLM and rule-based**, selected by `AgentMode`:

| Mode | Meaning |
| --- | --- |
| `AgentMode.LLM` | Calls a language model; suited to complex semantics |
| `AgentMode.RULE` | Pure local rules; offline and reproducible |

The mode is not a hard switch: when an LLM call fails, the implementation falls back to rules; the `penshot.plan()` synchronous entry always uses the rule path.

## Use Cases

- When you need to parse a script, plan shots, split fragments, generate prompts, or audit quality, call the corresponding business agent.
- Enable `AgentMode.LLM` for complex semantics; use `AgentMode.RULE` for offline, reproducible results.
- When the LLM is not configured or a call fails, rely on fallback strategies to revert to the rule implementation automatically.
- When you need to replace the behavior of a stage, wrap it through `StageFactoryPort` rather than editing agent internals.

## Agent overview

| Agent | Input | Output | LLM implementation | Rule implementation |
| --- | --- | --- | --- | --- |
| Script parsing | Raw text | `ParsedScript` | `LLMScriptParser` | `RuleScriptParser` |
| Shot planning | `ParsedScript` | `ShotSequence` | `LLMShotSegmenter` | `RuleShotSegmenter` |
| Fragment splitting | Shot sequence | `FragmentSequence` | `LLMVideoSplitter` | `RuleVideoSplitter` |
| Prompt generation | Fragments + parsing | `AIVideoInstructions` | `LLMPromptConverter` | `TemplatePromptConverter` |
| Quality audit | Instruction set | `QualityReport` | `LLMQualityAuditor` | `RuleQualityAuditor` |
| Continuity check | Plan views + contract | `ContinuityCheckResult` | Rules + style guard | Rules |

## Base classes

| Class | Purpose |
| --- | --- |
| `BaseAgent` | Shared LLM initialization, JSON parsing, retries, and error handling |
| `BaseLLMAgent` | LLM-oriented template methods that unify prompt construction and result validation |
| `BaseRepairableAgent` | Base class for agents with a repair loop, retrying at most as configured |
| `AgentMode` | The `llm` / `rule` mode enum |
| `GenerationStatus` | `pending` / `generating` / `success` / `failed` / `needs_retry` |

Base classes provide shared capabilities only and contain no specific business rules.

## Script parsing

`ScriptParserAgent` converts text into a structured script:

```text
Raw text
  → Scene heading detection
  → Character, dialogue, action, and element extraction
  → Weather, time, and audio context
  → ParsedScript
```

Responsibilities in detail:

- When LLM parsing fails, returns empty, or raises an exception, it automatically switches to rule-based parsing.
- Rule-based parsing is composed of `scene_segmenter`, `element_builder`, and `script_builder`.
- Scene headings, character names, and dialogue formats are all normalized.
- The parsing result is used to build the consistency contract and the script knowledge base.
- A parsing failure routes the workflow to retry or human intervention instead of returning an empty plan.

## Shot planning

`ShotSegmenterAgent` splits scenes into shots:

| Capability | Description |
| --- | --- |
| Narrative unit splitting | Partitioned by action, dialogue, and emotional shifts |
| Duration estimation | Dialogue length, action complexity, and shot type |
| Duration enhancement | Optional LLM enhancement that corrects shots that are too short or too long |
| Shot type | Medium shot, close-up, wide shot, over-the-shoulder, and so on |

The rule implementation is conservative and stable; the LLM implementation handles complex narratives better but may produce shots outside the duration range, so enhancement and validation are required.

## Fragment splitting

`VideoSplitterAgent` splits shots into independently generatable fragments:

- Default maximum of 5 seconds and minimum of 1 second.
- Splitting is triggered above the threshold (5.5 seconds by default).
- Supports both AI splitting and rule-based splitting.
- Writes `segment_index`, `total_segments`, the time offset, and the source shot revision number.
- Guarantees that fragments are consecutive by index and that the timeline is contiguous end to end.

## Prompt generation

`PromptConverterAgent` generates fragment-level generation instructions:

| Subcomponent | Purpose |
| --- | --- |
| `LLMPromptConverter` | Semantic prompt generation |
| `TemplatePromptConverter` | Template + rule assembly; usable offline |
| `CameraBuilder` | Shot size, camera position, movement, and camera parameters |
| `PromptTemplateManager` | Lexical recall of prompt templates |

The output includes the positive prompt, negative prompt, audio intent, duration, camera parameters, and asset references. Template recall is injected as reference only and does not override the generation result.

## Quality audit

`QualityAuditorAgent` performs rule-based auditing first, then decides per configuration whether to use LLM enhancement:

- Rule-based auditing covers scenes, characters, dialogue, action, duration, prompts, audio, style, shots, fragments, and continuity.
- LLM auditing is used for finer semantic judgments; when it fails, the rule results remain valid.
- The output is uniformly a `QualityReport`: total score, status, dimension scores, and findings.
- The audit conclusion directly drives the decisions of the `audit_quality` node.

See [Consistency and Quality](./consistency.md) for details.

## Continuity

Continuity is composed of several rule-based components:

| Component | Responsibility |
| --- | --- |
| `ContinuityGuardianChecker` | Six categories of checks: character, scene, action, style, time, and prop |
| `ContinuityRepairGenerator` | Generates repair parameters and suggests the source stage |
| `PromptStyleGuardian` | Style drift detection and initialization |
| Consistency contract | Character, scene, and prop anchors |

The continuity check does not depend on an LLM and its results are reproducible; the orchestrator routes repairs to the source stage.

## Collaboration boundaries

<div class="mermaid">flowchart LR
    A[Script parsing] --&gt; B[Shot planning] --&gt; C[Fragment splitting] --&gt; D[Prompt generation] --&gt; E[Quality audit] --&gt; F[Continuity check]
    A --&gt; G[Consistency contract]
    G --&gt; C
    G --&gt; D
    G --&gt; F</div>

| Constraint | Description |
| --- | --- |
| Does not call the workflow directly | Agents only process input and return models |
| Does not write `FilmPlan` directly | Assembly is unified through projection functions |
| Does not access the task queue directly | Task governance belongs to the adapter layer |
| Does not depend on the access layer | Importing `adapters` is forbidden |
| Does not swallow business errors | Returns `None` or raises, leaving the decision to the orchestrator |

## Fallback strategies

| Scenario | Fallback |
| --- | --- |
| LLM not configured / `enable_llm=False` | Use the rule implementation |
| LLM call raises an exception | Rule implementation as the fallback |
| LLM returns JSON that fails to parse | Retry once, then switch to rules |
| AI splitting fails | Rule-based splitting |
| LLM audit fails | Rule-based audit |
| Template recall is empty | Skip recall and continue generation |

Fallback is not a silent failure: warnings are logged and reflected in the quality report.

## Extension approach

- Adding an agent: place it in `agents/<domain>/` and provide LLM and rule implementations plus a factory.
- Replacing a stage: wrap the Stage created by `CommunityEngine` through `StageFactoryPort`.
- Adding a large model: extend `providers` and the `AgentMode.LLM` implementation first, rather than modifying the rule implementation.
- Do not construct `FilmPlan` or read/write checkpoints directly inside an agent.

## Notes and Recommendations

- Agents only process input and return models; they do not call workflows directly, write `FilmPlan`, access task queues, or import `adapters`, so keep these boundaries when extending.
- The synchronous `penshot.plan()` entry point always uses the rule path; use a task entry point with the LLM configured when you need LLM semantic parsing.
- Fallbacks are not silent failures: LLM call exceptions, JSON parse failures, AI splitting or audit failures all revert to rule implementations and record warnings in the quality report.
- LLM shot planning may produce shots outside the duration range and needs duration enhancement and validation; the rule implementation is more conservative and stable.
- Do not construct `FilmPlan` or read/write checkpoints inside agents; new agents should provide both LLM and rule implementations plus a factory.

## Related implementation

- Base classes: `agents/base/`
- Parsing: `agents/script_parser/`
- Shots: `agents/shot_planner/`
- Fragments: `agents/storyboard_generator/`
- Prompts: `agents/prompt_generator/`
- Audit and continuity: `agents/quality_validator/`
