---
title: "领域模型与词表"
sidebar_label: "领域模型与词表"
description: "PenShot 1.0 的框架无关领域层：规划策略、窗口、阶段、任务状态与工作流词表。"
keywords: ["领域模型","PlanningPolicy","SceneRange","PlanStage","PipelineState","TaskStatus","工作流词表"]
sidebar_position: 3
---

`core/domain` 是 1.0 最稳定的一层：不依赖 LangGraph、FastAPI、NeoTask 或任何智能体实现，只定义规划所需的策略、值对象、阶段、任务状态与工作流词表。它被 `agents`、`harness`、`engine` 与 `adapters` 共同引用。

## 使用场景

- 调用方需要理解或传入规划参数时，使用 `PlanningPolicy` 与 `PlanningRequest`。
- 需要按场景索引截取长剧本时，使用 `SceneRange` 值对象。
- 需要上报任务进度或引用阶段顺序时，使用 `PlanStage` 与 `STAGE_SPECS`。
- 需要跨层共享任务状态或工作流词表时，使用 `core/domain` 中不依赖框架的枚举。

## 规划策略

`PlanningPolicy` 是外部调用方唯一需要理解的规划参数集合。

| 字段 | 默认值 | 约束 | 作用 |
| --- | --- | --- | --- |
| `max_fragment_duration` | `5.0` | ≥ `min_fragment_duration` | 片段最大秒数 |
| `min_fragment_duration` | `1.0` | > 0 | 片段最小秒数 |
| `duration_split_threshold` | `5.5` | — | 超过该时长触发切分 |
| `prompt_length_min` | `20` | ≥ 0 | 提示词最小长度 |
| `prompt_length_max` | `200` | ≥ `prompt_length_min` | 提示词最大长度 |
| `max_total_loops` | `20` | ≥ 0 | 全局循环基数，图上限为其 2 倍 |
| `workflow_timeout` | `1800` | > 0 | 工作流超时（秒） |
| `language` | `None` | `zh` / `en` | 输出语言 |

构造时会立即执行约束校验，非法组合直接抛出 `ValueError`，不会拖到执行中才失败。

## 规划请求

`PlanningRequest` 是 `PlanningEngine` 的统一入参：

| 字段 | 说明 |
| --- | --- |
| `script` | 剧本文本 |
| `policy` | `PlanningPolicy`，默认值 |
| `metadata` | `script_id`、`task_id` 等业务信息 |
| `scene_range` | 窗口规划 |
| `continuity_context` | 跨轮连续性上下文 |
| `asset_manifest` | 下游资产回填 |

## 窗口值对象

`SceneRange` 描述按场景索引截取的窗口：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `start_index` | `0` | 起始场景索引（包含） |
| `end_index` | `None` | 结束索引（不包含），空表示到结尾 |
| `id_prefix` | `""` | 镜头/片段 ID 前缀，最长 16 字符 |
| `source_digest` | `""` | 源剧本摘要 |

索引基于整本剧本解析后的场景列表。窗口的运行时行为见[窗口规划](../advanced/window-planning.md)。

## 阶段

`PlanStage` 同时承担两件事：

1. 任务进度上报（`code`、`name`、`progress`）。
2. 阶段顺序与业务语义的单一来源。

| 阶段 | 进度 | 说明 |
| --- | --- | --- |
| `parsing_start` | 0 | 开始解析 |
| `parsing_script` | 10 | 解析剧本 |
| `parsing_complete` | 15 | 解析完成 |
| `segment_start` | 15 | 开始拆分镜头 |
| `segmenting` | 25 | 拆分镜头 |
| `segment_complete` | 30 | 镜头完成 |
| `split_start` | 30 | 开始片段切分 |
| `splitting` | 45 | 片段切分 |
| `split_complete` | 50 | 片段完成 |
| `convert_start` | 50 | 开始提示词转换 |
| `converting` | 65 | 提示词转换 |
| `convert_complete` | 70 | 提示词完成 |
| `audit_start` | 70 | 开始质量审查 |
| `auditing` | 80 | 质量审查 |
| `audit_complete` | 85 | 审查完成 |
| `continuity_start` | 85 | 开始连续性检查 |
| `continuity_checking` | 92 | 连续性检查 |
| `continuity_complete` | 95 | 连续性完成 |
| `output_start` | 95 | 开始输出 |
| `output_generating` | 98 | 生成输出 |
| `complete` | 100 | 完成 |

`STAGE_SPECS` 把阶段映射到能力 ID 与 Stage 名称，用于插件能力协商；`PlanStage` 只负责展示与顺序。

## 工作流词表

三个枚举是跨层共享的纯词表，避免 `agents`、`harness` 反向依赖 `engine.community`。

### `PipelineNode`

| 分类 | 节点 |
| --- | --- |
| 核心处理 | `parse_script`、`generate_assets`、`segment_shot`、`split_video`、`convert_prompt`、`route_model`、`audit_quality`、`continuity_check` |
| 修复与特殊 | `human_intervention`、`error_handler`、`loop_check` |
| 输出 | `generate_output`、`end` |

图实际包含前 12 个节点，`end` 是终止标记。

### `PipelineState`

| 状态 | 含义 |
| --- | --- |
| `success` | 完全成功 |
| `valid` | 有小问题但可继续 |
| `needs_repair` | 需要修复（合并了调整、修复、优化） |
| `needs_retry` | 需要重试 |
| `needs_human` | 需要人工 |
| `needs_asset_edit` | 人工已编辑资产 |
| `failed` | 失败 |
| `abort` | 中止 |

### `AgentStage`

描述业务阶段的业务语义值，例如 `parsed`、`assets_generated`、`segmented`、`split`、`converted`、`audited`、`continuity_check`、`completed`，以及控制节点 `error_handler`、`human_intervention`、`final_output`。

## 任务状态

| 枚举 | 值 | 说明 |
| --- | --- | --- |
| `TaskStatus.PENDING` | `pending` | 已创建未调度 |
| `SCHEDULED` | `scheduled` | 已入队 |
| `RUNNING` | `running` | 执行中 |
| `WAITING` | `waiting` | 等待人工 |
| `SUCCESS` | `success` | 成功 |
| `FAILED` | `failed` | 失败 |
| `CANCELLED` | `cancelled` | 已取消 |
| `NOT_FOUND` | `not_found` | 不存在 |
| `TIMEOUT` | `timeout` | 超时 |
| `UNKNOWN` | `unknown` | 未知 |

`TaskPriority` 使用整数优先级：`CRITICAL=0`、`HIGH=1`、`NORMAL=2`、`LOW=3`，数值越小越优先。

## 语言与媒体

- `ShotLanguage` 只有 `zh` 与 `en`，通过 `ShotLanguage.from_string()` 兼容大小写与空值。
- 语言在同步入口设置一次，遗留 Stage 通过全局语言状态读取。
- 媒体相关值对象（镜头类型、风格等）定义在 `core/domain/media.py`，不依赖提供者实现。

## 常量库

`core/constants` 集中管理跨模块常量，避免魔法数字散落：

| 文件 | 内容 |
| --- | --- |
| `recall.py` | 模板召回数量、注入上限 |
| `continuity.py` | 连续性权重与严重级别 |
| `storyboard.py` | 分镜与片段约束 |
| `prompt.py` | 提示词长度与结构常量 |
| `cache.py` | 缓存 TTL 与容量 |

新增常量优先进入常量库；只有确实只在一个模块内使用时才保留局部常量。

## 边界约束

- `core` 不 import `engine`、`agents`、`providers`、`harness`、`adapters`。
- 词表不包含业务实现，只有名称与语义。
- `PlanningPolicy` 不承载服务端基础设施配置；检查点目录、数据库连接等属于 `ShotConfig`。
- 领域层变更必须同步契约、文档与 `tests/architecture`。

## 注意事项与建议

- `PlanningPolicy` 构造时立即校验约束并抛 `ValueError`，不需要在业务代码里重复校验。
- `PlanningPolicy` 不承载基础设施配置；检查点目录、数据库连接等应放在 `ShotConfig`。
- `SceneRange` 索引基于整本剧本解析后的场景列表，且 `id_prefix` 不能超过 16 字符。
- `core` 不反向依赖任何实现层；领域层变更必须同步契约、文档与 `tests/architecture`。
- 新增常量优先进 `core/constants`，不要在各模块内散落魔法数字。

## 相关实现

- 策略与请求：`core/domain/planning.py`
- 阶段：`core/domain/plan_stages.py`
- 词表：`core/domain/workflow_vocabulary.py`
- 任务模型：`core/domain/tasks.py`
- 语言：`core/domain/shot_language.py`
