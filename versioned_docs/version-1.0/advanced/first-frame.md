---
title: "首帧与图生视频"
sidebar_label: "首帧与图生视频"
description: "PenShot 1.0 如何为片段生成静态首帧、运动提示词与首帧指令，并交给图生视频模型。"
keywords: ["首帧","图生视频","first frame","image_to_video","motion_prompt","资产锚点"]
sidebar_position: 4
---

图生视频模型需要一张静态首帧，再根据动作提示生成视频。首帧质量直接决定角色身份、构图与场景是否稳定，因此 PenShot 把首帧拆成独立步骤，而不是让模型自由发挥。

## 使用场景

- 片段路由为 `image_to_video` 时，为图生视频模型准备首帧提示词、运动提示词与首帧指令。
- 已回填角色三视图或场景静帧时，用资产锚点锁定首帧中的身份、服装与光照。
- 需要把“开始画面”和“接下来发生什么”分开控制时，分别使用 `image_prompt` 与 `motion_prompt`。
- 下游执行视频生成前，按 `asset_ref` 取首帧、没有资产时用 `image_prompt` 生成。

## 两段式生成

<div class="mermaid">flowchart LR
    A[片段提示词] --&gt; B[静态首帧提示词]
    B --&gt; C[文生图]
    C --&gt; D[首帧图]
    A --&gt; E[运动提示词]
    D --&gt; F[图生视频]
    E --&gt; F
    F --&gt; G[视频片段]</div>

| 阶段 | 输入 | 输出 |
| --- | --- | --- |
| 首帧 | 片段描述、角色锚点、场景锚点、风格 | `image_prompt` |
| 运动 | 片段动作、镜头运动、节奏 | `motion_prompt` |
| 下游执行 | 首帧图 + 运动提示词 | 视频片段 |

PenShot 只产出提示词与指令，不调用视频生成 API。

## 首帧提示词的构成

首帧提示词会组合：

1. **景别**：中景、特写、过肩等。
2. **角色外观锚点**：发型、服装、年龄、配饰。
3. **场景锚点**：地点、时间、天气、光照。
4. **风格锚点**：全局风格、色调、质感。
5. **静态视觉内容**：动作开始前的画面截面。

同时会做清洗：

- 剔除音频、画外音、广播等非视觉内容。
- 在动作线索（亮起、驶入、转身、抬头等）处截断，保证首帧是静态截面。
- 没有人物或视觉锚点时使用空镜提示 `empty scene, no people`。
- 晴天等中性天气不重复声明，避免提示词堆叠。

## 运动提示词

`motion_prompt` 只描述首帧之后发生的动作：

- 角色动作与位移。
- 镜头运动（推、拉、摇、移、跟）。
- 节奏与情绪变化。
- 需要保持的身份与服装约束。

这样首帧负责“看起来是谁、在哪里”，运动提示负责“接下来发生什么”。

## 输出字段

在 `instructions.route_plan.adapted_packages[*]` 中：

| 字段 | 说明 |
| --- | --- |
| `mode` | `image_to_video` 时启用两段式 |
| `asset_ref` | 首帧资产引用；没有时为空 |
| `image_prompt` | 首帧文生图提示词 |
| `motion_prompt` | 图生视频动作提示词 |
| `first_frame_instruction` | 下游可直接使用的首帧指令 |
| `camera_control` | 目标模型支持时输出结构化相机参数 |

在 `FilmPlan.model_route_plan.routes[*]` 中可以看到片段级 `mode` 与 `asset_ref`。

## 何时启用

启用图生视频的条件：

- 路由规则的 `mode` 为 `image_to_video`。
- 目标模型能力声明 `supports_image_to_video=true`。
- 片段存在可用的资产锚点或可构建首帧提示词。

以下情况会退化为文生视频：

- 目标模型不支持图生视频。
- 首帧提示词无法构建出有效静态画面。
- 片段时长或结构不适合两段式。

切换为文生视频时会清空 `asset_ref`、`image_prompt`、`motion_prompt` 与 `first_frame_instruction`，避免下游误用失效资产。

## 与资产计划的关系

首帧优先使用资产锚点：

| 资产 | 用途 |
| --- | --- |
| 角色三视图 | 锁定角色身份与服装 |
| 场景静帧 | 锁定地点、时间与光照 |
| 道具静帧 | 锁定关键道具形态 |

没有资产时，首帧提示词仍然可以独立生成，但一致性和可控性会下降。推荐先走[资产计划与交接](./asset-handoff.md)回填资产，再执行图生视频。

## 示例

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

## 下游执行建议

1. 先按 `asset_ref` 取首帧；没有时用 `image_prompt` 生成。
2. 首帧图与 `motion_prompt` 一起提交给图生视频模型。
3. 保持 `seed`、模型与分辨率稳定，减少片段间跳变。
4. 对首帧做一次人工抽检，尤其是角色身份与文字元素。
5. 片段时长不要超过目标模型能力声明中的 `max_duration`。

## 限制

- 首帧只保证“开始画面”一致，不保证整段视频的身份稳定。
- 文字渲染仍取决于目标模型能力；关键文字优先路由到文字渲染更强的模型。
- 复杂动作、多人交互与快速镜头运动仍可能需要人工筛选。
- 社区版不提供首帧质量评分，需由下游或人工判断。

## 注意事项与建议

- 首帧只保证“开始画面”一致，不保证整段视频的角色身份稳定；关键身份依赖资产锚点回填与下游抽检。
- 只有路由 `mode` 为 `image_to_video` 且目标模型声明 `supports_image_to_video=true` 时才启用两段式，否则退化为文生视频并清空首帧字段。
- 首帧提示词会在动作线索处截断并剔除音频、画外音等非视觉内容，编写片段描述时应保证动作开始前有可描绘的静态画面。
- 片段时长不要超过目标模型能力声明中的 `max_duration`；文字渲染效果仍取决于目标模型能力。
- 社区版不提供首帧质量评分，首帧与运动结果需由下游或人工筛选。

## 相关实现

- 首帧构建：`providers/model_adapter/first_frame_builder.py`
- 路由适配：`providers/model_adapter/model_router.py`
- 资产模型：`providers/assets/asset_models.py`
