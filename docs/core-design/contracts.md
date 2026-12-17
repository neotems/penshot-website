---
title: "共享契约"
sidebar_label: "共享契约"
description: "FilmPlan 1.0 的结构、必填字段、时间轴语义、引用完整性与两级校验规则。"
keywords: ["FilmPlan","共享契约","JSON Schema","生产语义校验","时间轴","extensions"]
sidebar_position: 2
---

`FilmPlan` 是 PenShot 对下游的唯一交付契约。所有入口——同步 SDK、异步任务、REST、MCP——最终都产出同一结构。1.0 的契约版本为 `schema_version: "1.0"`，与包版本相互独立。

## 使用场景

- 下游需要按统一结构解析分镜结果时，以 `FilmPlan` 1.0 为唯一交付契约。
- 需要校验字段级约束与引用完整性时，使用 Schema 校验与生产语义校验。
- 需要扩展契约时，把附加数据写入 `extensions` 命名空间，而不是新增核心字段。
- 需要修改契约时，按「快照 → 生成绑定 → 契约测试 → 文档」的流程同步。

## 顶层结构

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `schema` | `"penshot.film_plan"` | 固定契约标识 |
| `schema_version` | `"1.0"` | 结构版本 |
| `plan_id` | string | 计划标识 |
| `revision` | int ≥ 1 | 同一 `plan_id` 下单调递增的修订号 |
| `timeline_origin` | datetime | 时间轴 UTC 原点 |
| `project_id` | string \| null | 可选的平台项目关联 |
| `status` | `DRAFT` / `READY` / `NEEDS_MANUAL` / `FAILED` | 计划状态 |
| `script` | `Script` | 原始剧本，必须保留全文 |
| `storyboard` | `Storyboard` | 分镜板与序列登记 |
| `characters` | `Character[]` | 角色 |
| `scenes` | `Scene[]` | 场景 |
| `shots` | `Shot[]` | 镜头 |
| `fragments` | `Fragment[]` | 可独立生成的片段 |
| `prompts` | `Prompt[]` | 提示词 |
| `assets` | `ResourceReference[]` | 资源引用，不含二进制与凭据 |
| `style_profile` | `StyleProfile` | 全局风格 |
| `story_analysis` | `StoryAnalysis` | 主题、类型、角色弧光等分析 |
| `audio_plan` | `AudioPlan` | 音频轨道与意图 |
| `model_route_plan` | `ModelRoutePlan` | 片段到目标模型的映射 |
| `continuity` | `Continuity` | 连续性分数、状态与问题 |
| `quality_report` | `QualityReport` | 质量评分、结论与发现项 |
| `provenance` | `Provenance` | 来源、生产者、工具版本 |
| `extensions` | object | 命名空间化扩展，核心字段不得迁入 |

所有模型都设置 `extra: forbid`。未声明的字段会被拒绝，扩展只能写入 `extensions`。

## 关键子结构

### Script

| 字段 | 说明 |
| --- | --- |
| `script_id` | 全计划内唯一 |
| `title` | 标题 |
| `content` | 原始文本，不得用摘要覆盖 |
| `format` | 例如 `plain_text` |
| `language` | `zh` / `en` 等 |
| `metadata` | 附加信息 |
| `created_at` / `updated_at` | 时间戳 |

### Shot

| 字段 | 说明 |
| --- | --- |
| `shot_id` | 唯一 |
| `storyboard_id` | 必须等于 `storyboard.storyboard_id` |
| `sequence_id` | 必须已登记在 `storyboard.sequence_ids` |
| `scene_id` | 必须引用已存在的场景 |
| `shot_number` | 从 1 开始 |
| `duration_seconds` | 大于 0 |
| `shot_type` | 七种枚举之一，如 `medium`、`close_up` |
| `camera` / `action` / `visual_description` | 可选结构化描述 |
| `character_ids` / `prop_ids` / `prompt_ids` | 可选引用列表 |

### Fragment

| 字段 | 说明 |
| --- | --- |
| `schema` / `schema_version` | 固定为 `penshot.fragment` / `1.0` |
| `fragment_id` | 唯一 |
| `shot_id` / `source_shot_id` | 二者都指向源镜头 |
| `scene_id` | 必须与源镜头场景一致 |
| `start_time` | 必须等于 `timeline_origin + start_seconds` |
| `start_seconds` | 相对时间轴原点的秒偏移 |
| `duration_seconds` | 大于 0，上限由目标模型能力决定 |
| `description` | 片段描述 |
| `shot_type` | 与镜头一致的枚举 |
| `main_character` | 主要角色 ID 或 `null` |
| `segment_index` | 从 1 连续递增 |
| `total_segments` | 必须等于该镜头的实际片段数 |
| `provenance` | 生产者、生成时间、源镜头修订号 |

### Prompt

| 字段 | 说明 |
| --- | --- |
| `prompt_id` | 唯一 |
| `target_type` | `general` / `video` / `image` / `character` / `scene` |
| `target_id` | 目标实体 ID；视频提示词必须指向存在的片段 |
| `content` | 正向提示词 |
| `negative_prompt` | 负向提示词 |
| `parameters` | 模型、时长、种子、相机等参数 |
| `language` / `metadata` | 可选 |

## 时间轴语义

`FilmPlan` 同时提供绝对时间与数值偏移：

```text
fragment.start_time    = timeline_origin + start_seconds
fragment.start_seconds = 相对原点秒数
fragment.duration_seconds = 片段时长
```

约束：

- 同一 `source_shot_id` 的片段必须按 `segment_index` 从 1 连续编号。
- `total_segments` 必须等于该镜头的实际片段数。
- 全部片段按 `start_seconds` 排序后必须首尾相接，不允许重叠或空洞。
- 敏感时间比较使用 `1e-9` 容差，避免浮点误差误报。

## 校验流程

输出前后各有一道关卡：

<div class="mermaid">flowchart LR
    A[组装 FilmPlan] --&gt; B[JSON Schema 校验]
    B --&gt; C[生产语义校验]
    C --&gt; D[Pro 扩展校验]
    D --&gt; E[返回或落盘]</div>

### 1. JSON Schema 校验

- 基于共享契约快照生成 JSON Schema。
- 校验字段类型、枚举、长度、格式与必填项。
- 错误按稳定路径排序，便于定位。

### 2. 生产语义校验

在结构合法的基础上，继续检查跨实体关系：

- `storyboard.script_id`、`characters[*].script_id`、`scenes[*].script_id`、`quality_report.script_id` 必须与 `script.script_id` 一致。
- 镜头引用的场景、序列、角色、提示词必须存在。
- 片段的源镜头、场景、主要角色必须存在。
- 片段序号连续、`total_segments` 正确、时间轴连续。
- `style_profile.reference_asset_ids` 与 `story_analysis.character_arcs` 的引用必须存在。
- 重复的稳定标识会被拒绝。

### 3. Pro 扩展校验

`extensions["penshot.pro"]` 只允许写入项目、会话与输入版本引用，并校验嵌套引用属于同一项目与会话。其他扩展命名空间由提供方自行约束。

## 契约快照与代码生成

- 快照位于 `core/contracts/shared/snapshots/`。
- Pydantic 绑定由 `tools/sync_contracts.py` 生成，生成依赖 `datamodel-code-generator`（`penshot[codegen]`）。
- 修改契约时的推荐顺序：更新快照 → 重新生成绑定 → 运行契约测试 → 更新文档。

## 扩展命名空间

1.0 已使用的命名空间：

| 命名空间 | 内容 |
| --- | --- |
| `penshot.workflow` | `task_id`、`domain_schema` 等编排信息 |
| `penshot.splitter` | 片段切分统计 |
| `penshot.pro` | 专业版项目/会话/输入版本引用 |

插件自定义扩展应使用反向域名或 `penshot.plugins.<plugin_id>` 形式，避免冲突。

## 精简示例

以下示例省略了部分嵌套细节，完整字段以契约快照为准：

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

## 注意事项与建议

- 所有模型 `extra: forbid`，新增字段只能写入 `extensions`，核心字段不得迁入扩展命名空间。
- 修改契约必须按「更新快照 → 生成绑定 → 跑契约测试 → 更新文档」执行，不要手改生成文件。
- 片段按 `start_seconds` 排序后必须首尾相接，时间比较使用 `1e-9` 容差；自定义校验要保持一致。
- 引用完整性覆盖脚本、分镜、镜头、片段、提示词与扩展引用，重复稳定标识会被拒绝。
- 插件扩展使用反向域名或 `penshot.plugins.<plugin_id>`，避免与 `penshot.workflow` / `penshot.splitter` 冲突。

## 相关实现

- 绑定模型：`core/contracts/shared/generated.py`
- 校验入口：`core/validation/validation.py`
- 语义规则：`_production_semantics`
- Pro 扩展：`core/domain/pro_context.py`
