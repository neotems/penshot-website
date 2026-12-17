---
title: "端到端示例"
sidebar_label: "端到端示例"
description: "用一段 30 秒短剧跑通 PenShot 1.0：输入剧本、同步调用、FilmPlan 输出节选与逐字段解读。"
keywords: ["端到端示例","FilmPlan 示例","分镜输出","片段","提示词","模型路由"]
sidebar_position: 3
---

本页用一段 30 秒剧本走完一次完整规划，重点看**输出长什么样**，以及每个字段在后续环节怎么用。

## 使用场景

- 第一次跑通 PenShot 时，用一段短剧本走完一次规划并对照输出节选理解各字段。
- 需要确认下游如何消费 `shots`、`fragments`、`prompts` 与 `model_route_plan` 时，参考“怎么读这份输出”。
- 需要从 Python SDK 切换到 CLI 或 REST 时，参考“换成其他入口”的命令示例。

## 输入剧本

```text
深夜，林然裹着毯子蜷在沙发上，手机屏幕亮起。
```

## 发起一次规划

```python
import penshot

film_plan = penshot.plan(
    "深夜，林然裹着毯子蜷在沙发上，手机屏幕亮起。",
    policy={"max_fragment_duration": 5.0, "language": "zh"},
)

print(film_plan.status)  # READY
```

## 输出节选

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

字段全量说明见[共享契约](../core-design/contracts.md)，此处只保留主干。

## 怎么读这份输出

| 字段 | 含义 | 下游怎么用 |
| --- | --- | --- |
| `shots` | 叙事镜头，带景别、时长与机位 | 人工校对节奏与镜头语言 |
| `fragments` | 按模型时长上限切开的最小生成单元 | 一个片段对应一次视频生成请求 |
| `prompts` | 片段级正向/负向提示词，`target_id` 指向片段 | 直接提交给视频模型 |
| `model_route_plan` | 片段到目标模型与参数的映射 | 决定走哪个生成服务 |
| `quality_report` | 规则质量门禁的评分与结论 | 决定是否需要修复重跑 |
| `continuity` | 角色、场景、动作、风格、时间、道具六类检查结果 | 有问题时按来源阶段回修 |

## 三个常见疑问

| 疑问 | 原因 |
| --- | --- |
| 为什么 4.63 秒的镜头还切成两段 | 片段上限由 `max_fragment_duration` 与目标模型能力共同决定，切分点落在动作或语义边界 |
| 为什么提示词是英文 | 目标视频模型多为英文提示；`language` 只约束解析与叙述输出 |
| 为什么 `assets` 里没有图片 | 社区版默认只输出声明式资产计划，显式启用文生图才产出静态锚点 |

## 换成其他入口

```bash
penshot breakdown "深夜，林然裹着毯子蜷在沙发上，手机屏幕亮起。" --sync -o out.json
```

```bash
curl -X POST http://localhost:8000/api/v1/storyboard/sync \
  -H "Content-Type: application/json" \
  -d '{"script": "深夜，林然裹着毯子蜷在沙发上，手机屏幕亮起。", "language": "zh"}'
```

各入口的取舍见[入口选型](./entry-guide.md)。

## 注意事项与建议

- 示例中的 `model_route_plan` 与 `assets` 为演示节选，完整字段以[共享契约](../core-design/contracts.md)为准，不要照抄字段名到生产代码。
- `language` 只约束解析与叙述输出；提示词是否英文由目标模型与适配层决定。
- 社区版默认只输出声明式资产计划，需要静态锚点时显式启用文生图。
- 切分点落在动作或语义边界，片段时长由 `max_fragment_duration` 与模型能力共同约束，不要假设固定秒数。
- 切换入口（CLI / REST）时产物键保持一致，返回结构以入参 `language` 与目标模型为准。

## 下一步

- [共享契约](../core-design/contracts.md)：字段级约束与校验规则
- [模型路由](../advanced/model-routing.md)：为什么选中这个模型
- [窗口规划](../advanced/window-planning.md)：剧本超过单次上下文时怎么切
