---
title: "窗口规划"
sidebar_label: "窗口规划"
description: "按解析后的场景索引处理长剧本：SceneRange、连续性上下文、ID 前缀与社区版边界。"
keywords: ["窗口规划","SceneRange","长剧本","场景索引","continuity_context","Native"]
sidebar_position: 1
---

窗口规划解决“剧本太长，一次调用超出模型上下文或成本预算”的问题。1.0 按**解析后的场景索引**截取窗口，而不是按原始文本行号切分。

## 使用场景

- 剧本太长、一次调用超出模型上下文或成本预算时，按解析后的场景索引截取窗口处理。
- 需要连续处理多个窗口并保持衔接时，为每个窗口设置 `id_prefix` 并传入 `continuity_context`。
- 需要大批量窗口调用时，依赖 `scene_range` 或 `continuity_context` 自动走 Native 快速路径，或显式指定 `pipeline="native"`。
- 窗口处理完成后，需要确认实际覆盖范围时，读取 `FilmPlan.extensions["penshot.window"]`。

## 基本用法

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

`SceneRange` 字段：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `start_index` | `0` | 起始场景索引（包含） |
| `end_index` | `None` | 结束场景索引（不包含）；为空表示到结尾 |
| `id_prefix` | `""` | 为镜头、片段 ID 加前缀，避免多窗口冲突；最长 16 字符，不能含空白 |
| `source_digest` | `""` | 源剧本摘要，用于跨窗口追溯 |

索引基于整份剧本解析出的 `scenes` 列表，`start_index` 从 0 开始。

## 自动走 Native

存在 `scene_range` 时，`pipeline="auto"` 会使用 Native 快速路径：

```python
film_plan = penshot.plan(script, scene_range={"start_index": 10, "end_index": 20})
```

也可以显式指定：

```python
film_plan = penshot.plan(script, scene_range={...}, pipeline="native")
```

Native 路径顺序执行阶段，不建立 LangGraph 状态图，适合大批量窗口调用。

## 前置条件

窗口规划要求剧本包含**显式场景标题**：

```text
场景一 咖啡馆 清晨
林然坐在窗边读书。

场景二 街道 黄昏
林然走出咖啡馆。
```

原因：

- 只有显式标题才能可靠地把场景映射回原文片段。
- 缺少标题时，系统无法保证窗口边界不切断动作或对白。

不满足条件时会抛出明确错误：

```text
窗口规划要求显式场景标题；当前剧本无法可靠切分，请改为整本规划
```

## 窗口内的一致性

窗口之间不共享完整的镜头与片段序列，因此需要：

1. **ID 前缀**：给每个窗口设置不同的 `id_prefix`，避免 `shot_001`、`frag_001` 冲突。
2. **连续性上下文**：把上一窗口末尾的角色、场景、道具状态传入 `continuity_context`，让下一窗口能延续。
3. **源摘要**：用 `source_digest` 标记同一份剧本的不同窗口。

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

`continuity_context` 存在时同样自动使用 Native。

## 输出标记

窗口规划会在 `FilmPlan.extensions["penshot.window"]` 写入：

| 字段 | 说明 |
| --- | --- |
| `start_index` / `end_index` | 实际窗口范围 |
| `total_scenes` | 全剧本场景总数 |
| `scene_ids` | 窗口内场景 ID |
| `id_prefix` | 调用方传入的前缀 |
| `source_digest` | 源摘要 |
| `content_scope` | `window` 或 `full` |

调用方可以据此确认窗口边界，并在合并时校验覆盖范围。

## 社区版边界

| 能力 | 社区版 | 专业版 |
| --- | --- | --- |
| 按场景索引窗口 | 支持 | 复用 |
| 跨窗口连续性上下文 | 支持（调用方传入） | 自动管理与持久化 |
| 窗口自动切分与批量调度 | 不支持 | 支持 |
| 跨窗口结果合并 | 不负责 | 支持 |
| 超长剧本跨块增强 | 不支持 | 支持 |

:::warning

社区版不提供“自动把整本长剧本拆成多个窗口并合并结果”的调度器。调用方需要自行决定窗口边界、传入上下文并合并 `FilmPlan`。镜头与片段 ID 的前缀也要由调用方保证唯一。

:::

## 推荐流程

<div class="mermaid">flowchart LR
    A[解析整本剧本] --&gt; B[按场景标题选择窗口]
    B --&gt; C[调用 plan 处理窗口 1]
    C --&gt; D[提取末尾状态]
    D --&gt; E[调用 plan 处理窗口 2]
    E --&gt; F[合并与校验]</div>

1. 先用规则或 LLM 解析整本剧本，确认场景数量与标题。
2. 按场景索引切分窗口，避免在动作或对白中间截断。
3. 为每个窗口设置唯一 `id_prefix`。
4. 把上一窗口末尾状态传入 `continuity_context`。
5. 合并后检查片段 ID、时间轴与引用是否冲突。

## 注意事项与建议

- 窗口规划要求剧本包含显式场景标题；缺少标题会直接报错，需改为整本规划或先补标题。
- 索引基于整本剧本解析后的 `scenes` 列表而不是原始文本行号，`start_index` 从 0 开始。
- 每个窗口必须设置唯一 `id_prefix`（最长 16 字符、不能含空白），避免 `shot_001` / `frag_001` 在合并时冲突。
- 社区版不提供自动切分与跨窗口合并的调度器；窗口边界、`continuity_context` 传递与结果合并都由调用方负责。
- 合并后检查片段 ID、时间轴与引用是否冲突，并用 `extensions["penshot.window"]` 校验覆盖范围。

## 相关实现

- 窗口值对象：`core/domain/planning.py`
- 窗口截取：`engine/community/pipeline.py` 的 `_select_window`
- 自动引擎选择：`engine/community/runtime.py`
