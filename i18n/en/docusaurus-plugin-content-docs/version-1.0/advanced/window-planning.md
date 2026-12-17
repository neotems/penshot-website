---
title: "Window Planning"
sidebar_label: "Window Planning"
description: "Processing long scripts by parsed scene index: SceneRange, continuity context, ID prefixes, and the boundaries of the community edition."
keywords: ["window planning","SceneRange","long scripts","scene index","continuity_context","Native"]
sidebar_position: 1
---

Window planning solves the problem of "the script is too long for a single call, exceeding the model context or the cost budget". 1.0 slices windows by the **parsed scene index**, rather than splitting by raw text line numbers.

## Use Cases

- When a script is too long for one call due to context or cost budget, slice windows by the parsed scene index.
- When processing multiple windows in sequence and keeping continuity, set `id_prefix` for each window and pass `continuity_context`.
- For large batches of window calls, rely on `scene_range` or `continuity_context` to auto-select the Native fast path, or specify `pipeline="native"` explicitly.
- After processing windows, read `FilmPlan.extensions["penshot.window"]` to confirm the actual coverage.

## Basic Usage

```python
import penshot

film_plan = penshot.plan(
    long_script,
    scene_range={
        "start_index": 0,
        "end_index": 10,
        "id_prefix": "w1",
    },
)
```

`SceneRange` fields:

| Field | Default | Description |
| --- | --- | --- |
| `start_index` | `0` | Start scene index (inclusive) |
| `end_index` | `None` | End scene index (exclusive); empty means through the end |
| `id_prefix` | `""` | Prefixes shot and fragment IDs to avoid conflicts across windows; up to 16 characters, no whitespace |
| `source_digest` | `""` | Source script digest, used for cross-window tracing |

Indexes are based on the `scenes` list parsed from the entire script, and `start_index` begins at 0.

## Automatic Native Execution

When `scene_range` is present, `pipeline="auto"` uses the Native fast path:

```python
film_plan = penshot.plan(script, scene_range={"start_index": 10, "end_index": 20})
```

You can also specify it explicitly:

```python
film_plan = penshot.plan(script, scene_range={...}, pipeline="native")
```

The Native path executes stages sequentially without building a LangGraph state graph, which suits large batches of windowed calls.

## Prerequisites

Window planning requires the script to contain **explicit scene headings**:

```text
场景一 咖啡馆 清晨
林然坐在窗边读书。

场景二 街道 黄昏
林然走出咖啡馆。
```

Reasons:

- Only explicit headings reliably map scenes back to their original text spans.
- Without headings, the system cannot guarantee that window boundaries avoid cutting through actions or dialogue.

When the condition is not met, a clear error is raised:

```text
窗口规划要求显式场景标题；当前剧本无法可靠切分，请改为整本规划
```

## Consistency Within Windows

Windows do not share a complete shot and fragment sequence, so the following are needed:

1. **ID prefixes**: give each window a different `id_prefix` to avoid conflicts between `shot_001` and `frag_001`.
2. **Continuity context**: pass the character, scene, and prop states from the end of the previous window into `continuity_context`, so the next window can continue from them.
3. **Source digest**: use `source_digest` to mark different windows of the same script.

```python
window_2 = penshot.plan(
    script,
    scene_range={"start_index": 10, "end_index": 20, "id_prefix": "w2"},
    continuity_context={
        "characters": ["林然"],
        "last_scene": "咖啡馆",
        "appearance": {"林然": "白色毛衣，长发"},
    },
)
```

When `continuity_context` is present, Native execution is likewise selected automatically.

## Output Markers

Window planning writes the following to `FilmPlan.extensions["penshot.window"]`:

| Field | Description |
| --- | --- |
| `start_index` / `end_index` | Actual window range |
| `total_scenes` | Total number of scenes in the whole script |
| `scene_ids` | Scene IDs within the window |
| `id_prefix` | Prefix passed by the caller |
| `source_digest` | Source digest |
| `content_scope` | `window` or `full` |

Callers can use this to confirm window boundaries and verify coverage when merging.

## Community Edition Boundaries

| Capability | Community Edition | Professional Edition |
| --- | --- | --- |
| Window by scene index | Supported | Reused |
| Cross-window continuity context | Supported (passed by the caller) | Automatically managed and persisted |
| Automatic window splitting and batch scheduling | Not supported | Supported |
| Cross-window result merging | Not handled | Supported |
| Cross-chunk enhancement for very long scripts | Not supported | Supported |

:::warning

The community edition does not provide a scheduler that "automatically splits an entire long script into multiple windows and merges the results". Callers must decide window boundaries, pass context, and merge `FilmPlan` objects themselves. Callers must also ensure shot and fragment ID prefixes are unique.

:::

## Recommended Flow

<div class="mermaid">flowchart LR
    A[Parse the whole script] --&gt; B[Select windows by scene heading]
    B --&gt; C[Call plan for window 1]
    C --&gt; D[Extract end state]
    D --&gt; E[Call plan for window 2]
    E --&gt; F[Merge and validate]</div>

1. First parse the whole script with rules or an LLM to confirm the scene count and headings.
2. Split windows by scene index, avoiding cuts in the middle of actions or dialogue.
3. Set a unique `id_prefix` for each window.
4. Pass the end state of the previous window into `continuity_context`.
5. After merging, check fragment IDs, the timeline, and references for conflicts.

## Notes and Recommendations

- Window planning requires the script to contain explicit scene headings; without them it raises an error and you must plan the full script or add headings first.
- Indexes are based on the `scenes` list parsed from the whole script, not on raw text line numbers, and `start_index` starts from 0.
- Each window must set a unique `id_prefix` (at most 16 characters, no whitespace) to avoid `shot_001` / `frag_001` collisions when merging.
- The community edition provides no automatic splitting or cross-window merge scheduler; window boundaries, `continuity_context` passing, and result merging are the caller responsibility.
- After merging, check fragment IDs, timeline, and references for conflicts, and verify coverage with `extensions["penshot.window"]`.

## Related Implementation

- Window value objects: `core/domain/planning.py`
- Window slicing: `_select_window` in `engine/community/pipeline.py`
- Automatic engine selection: `engine/community/runtime.py`
