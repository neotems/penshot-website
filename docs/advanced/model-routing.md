---
title: "模型路由"
sidebar_label: "模型路由"
description: "PenShot 1.0 的模型能力注册表、路由特征、规则匹配、时长兜底与提示词适配。"
keywords: ["模型路由","能力注册表","RoutePlan","文生视频","图生视频","runway","kling","sora"]
sidebar_position: 3
---

不同视频模型在时长、文字渲染、人物一致性、镜头控制与美学倾向上差异明显。模型路由的职责是：**为每个片段选择更合适的模型与生成模式，并输出可解释的决策**。

## 使用场景

- 片段含必须清晰渲染的文字（字幕、招牌等）时，通过 `critical_text` 规则优先路由到文字渲染更强的模型。
- 多角色长片段对人物一致性要求高时，优先选择一致性更高的模型并走图生视频模式。
- 片段时长超出默认模型上限时，依赖时长兜底自动选择能覆盖时长的候选模型。
- 需要区分电影感 / 写实 / 动漫风格或控制首尾帧时，通过路由特征与生成模式匹配目标模型。

## 能力注册表

内置模型：

| 模型 | 最大时长 | 图生视频 | 镜头控制 | 文字渲染 | 人物一致性 | 风格倾向 |
| --- | --- | --- | --- | --- | --- | --- |
| `runway_gen4` | 10s | 是 | 是 | 0.5 | 0.8 | 电影感 |
| `kling_3` | 10s | 是 | 是 | 0.7 | 0.9 | 写实 |
| `luma_dream` | 5s | 是 | 是 | 0.6 | 0.7 | 电影感 |
| `sora_2` | 60s | 否 | 否 | 0.95 | 0.85 | 写实 |
| `pika_2` | 4s | 是 | 是 | 0.4 | 0.6 | 动漫 |

可以通过 `register_model()` 注册自定义模型能力。

## 路由特征

每个片段先被抽取为一组确定性特征：

| 特征 | 取值 | 来源 |
| --- | --- | --- |
| `has_critical_text` | bool | 是否含需要清晰渲染的文字 |
| `motion_complexity` | low / medium / high | 动作描述与镜头运动 |
| `character_consistency_need` | low / medium / high | 角色是否为主要主体 |
| `style_bias` | realistic / cinematic / anime | 全局风格与提示词 |
| `duration` | 秒 | 片段时长 |
| `needs_first_last_frame` | bool | 是否需要首尾帧控制 |

## 默认规则

规则按 `priority` 从大到小匹配，命中第一条即停止：

| 优先级 | 规则 | 条件 | 目标 | 模式 |
| --- | --- | --- | --- | --- |
| 100 | `critical_text` | 含关键文字 | `kling_3` | 图生视频 |
| 90 | `high_consistency` | 人物一致性需求高 | `kling_3` | 图生视频 |
| 80 | `complex_motion` | 动作复杂度高 | `sora_2` | 文生视频 |
| 70 | `anime_style` | 动漫风格 | `kling_3` | 文生视频 |
| 60 | `cinematic_long_take` | 电影感且时长 ≥ 8s | `runway_gen4` | 文生视频 |

未命中规则时使用 `routing.default_model`（默认 `kling_3`）。

## 配置

`settings.yaml`：

```yaml
routing:
  enabled: true
  default_model: "kling_3"
  rules:
    - name: "critical_text"
      priority: 100
      conditions:
        has_critical_text: true
      model: "kling_3"
      mode: "image_to_video"
    - name: "complex_motion"
      priority: 80
      conditions:
        motion_complexity: "high"
      model: "sora_2"
      mode: "text_to_video"
```

`conditions` 支持：

| 条件 | 说明 |
| --- | --- |
| `has_critical_text` | 是否含关键文字 |
| `character_consistency_need` | 一致性需求 |
| `motion_complexity` | 动作复杂度 |
| `style_bias` | 风格倾向 |
| `min_duration` / `max_duration` | 时长范围 |
| `needs_first_last_frame` | 是否需要首尾帧 |

规则引用了未注册模型时会被跳过，避免产出下游无法消费的路由。

## 时长兜底

当目标模型的最大时长不足以覆盖片段时：

1. 从已注册模型中选择 `max_duration >= 片段时长` 的候选。
2. 优先人物一致性更高的模型。
3. 一致性相同时选择最大时长更小的模型，避免能力过剩。
4. 在路由原因中记录 `duration_fallback:<model>`。

## 生成模式

| 模式 | 行为 |
| --- | --- |
| `text_to_video` | 直接用提示词生成视频 |
| `image_to_video` | 先生成首帧静态图，再由图生视频模型驱动动作 |

图生视频模式会补充：

| 字段 | 说明 |
| --- | --- |
| `asset_ref` | 资产锚点引用 |
| `image_prompt` | 首帧文生图提示词，取动作开始前的静态截面 |
| `motion_prompt` | 首帧之后的动作序列 |
| `first_frame_instruction` | 下游首帧生成指令 |

切换到文生视频时会清理这些字段，避免下游拿到失效资产。

## 输出

`FilmPlan.model_route_plan.routes` 与 `instructions.route_plan` 都包含路由结果：

```json
{
  "routes": [
    {
      "fragment_id": "frag_001",
      "target_model": "kling_3",
      "reason": "rule:high_consistency",
      "mode": "image_to_video",
      "asset_ref": "s3://bucket/assets/char_001_front.png",
      "capability": {
        "model_name": "kling_3",
        "max_duration": 10.0,
        "supports_image_to_video": true,
        "character_consistency": 0.9
      },
      "warnings": []
    }
  ]
}
```

`instructions.route_plan.adapted_packages` 还会包含每个片段的模型专属提示词、负向提示词、时长、相机与结构化相机参数。

## 适配器

模型适配器负责把通用提示词转换为目标模型的表达：

- 长度裁剪与关键词保留。
- 风格、镜头、时长与相机参数重写。
- 图生视频的首帧与运动提示词拆分。
- 不支持的结构化参数降级为自然语言。

`ModelAdapterPort` 可以由插件替换；默认实现为 `DefaultModelAdapter`。

## 调试建议

| 现象 | 排查 |
| --- | --- |
| 片段总是命中同一规则 | 检查优先级与条件是否过宽 |
| 路由到不支持图生视频的模型 | 检查规则 `mode` 与模型能力 |
| 时长被兜底 | 查看 `reason` 中的 `duration_fallback` |
| 下游无法消费 | 检查 `model_route_plan` 与 `instructions` 是否都读取了正确字段 |
| 风格漂移 | 检查 `style_bias` 抽取与 `style_profile` 是否一致 |

## 注意事项与建议

- 默认规则按 `priority` 从大到小匹配且命中第一条即停止，新增规则前先确认不会遮蔽已有规则。
- 规则引用了未注册模型时会被跳过；自定义模型需先 `register_model()`，再在 `routing.rules` 中引用。
- 图生视频需要目标模型支持 `supports_image_to_video`；切回文生视频会清理 `asset_ref`、`image_prompt` 等字段。
- 目标模型 `max_duration` 不足时会走时长兜底并在 `reason` 中记录 `duration_fallback:<model>`，排查路由异常时先看 `reason`。
- 路由是确定性步骤，失败只告警并继续；但提示词为空会让 `route_model` 节点 `FAILED`。

## 相关实现

- 路由引擎：`providers/model_adapter/model_router.py`
- 能力注册表：`providers/model_adapter/capability_registry.py`
- 路由模型：`providers/model_adapter/model_models.py`
- 首帧构建：`providers/model_adapter/first_frame_builder.py`
