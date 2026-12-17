---
title: "工作流节点"
sidebar_label: "工作流节点"
description: "PenShot 1.0 LangGraph 编排的 12 个节点、条件边、决策状态、循环与重试上限。"
keywords: ["LangGraph","工作流节点","条件边","回滚","循环防护","人工干预"]
sidebar_position: 3
---

LangGraph 工作流由 **12 个节点**组成：8 个业务节点、3 个控制节点（人工、错误、循环）与 1 个输出节点。节点之间通过决策函数返回的 `PipelineState` 或节点名路由。

## 使用场景

- 需要理解 LangGraph 工作流从 `parse_script` 到 `generate_output` 的执行顺序与条件边时，参考图结构。
- 需要排查某个节点为什么重试、修复或转人工时，查看对应节点的决策表。
- 需要调整循环与重试上限时，参考各节点上限与全局循环上限。
- 需要新增或替换节点行为时，结合 `StageFactoryPort` 与工作流支撑组件。

## 图结构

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
    Q -. 修复/重试 .-&gt; S
    Q -. 重试 .-&gt; C
    K -. 按来源阶段 .-&gt; S
    K -. 按来源阶段 .-&gt; V
    K -. 按来源阶段 .-&gt; C
    S -. 失败 .-&gt; E[error_handler]
    Q -. 失败 .-&gt; E
    E -. 人工 .-&gt; H[human_intervention]
    H -. 继续/重试/修复 .-&gt; S
    O --&gt; END[(END)]</div>

## 业务节点

### 1. `parse_script`：剧本解析

**输入**：原始剧本文本、语言、`ShotConfig`。

**处理**：

- 识别剧本格式（自然语言、标准剧本、已有分镜等）。
- 优先使用 LLM 解析；LLM 异常或不可用时自动降级到规则解析。
- 解析产物包含场景、角色、对白、动作元素、天气、音频上下文等。
- 解析结果写入本地剧本知识库（失败只告警，不阻断主流程）。

**决策**：

| 情况 | 决策 |
| --- | --- |
| 解析结果存在且有效、至少 1 个场景 | `SUCCESS` |
| 结果为空 / 无效 / 无场景，仍有阶段重试 | `NEEDS_RETRY` |
| 同上但重试耗尽 | `NEEDS_HUMAN` |

### 2. `generate_assets`：资产锚点

**处理**：

- 基于解析结果生成角色、场景、道具的声明式资产计划与提示词。
- 默认只输出提示词，不调用生图 API。
- 显式启用文生图配置时，生成静态资产锚点并落盘。

**决策**：

- 未启用或部分失败：`VALID`，保留提示词继续，不阻断分镜。
- 已启用但全部失败：`VALID` 并记录告警，由下游首帧兜底。
- 缺少解析结果：`FAILED`。

### 3. `segment_shot`：镜头规划

**处理**：

- 按叙事单元拆分镜头，估算时长并做时长增强。
- 校验镜头时长范围（默认 `1.0s ~ 60.0s`）。
- 校验镜头主角色属于一致性契约；缺失角色会补登记后复检。

**决策**：

- 出现过短 / 过长镜头：可重试则 `NEEDS_RETRY`，否则 `NEEDS_REPAIR`。
- 契约引用失败：附带修复参数后重试或修复。
- 无镜头：`FAILED`。

### 4. `split_video`：片段切分

**处理**：

- 将镜头切分为不超过目标时长（默认 5 秒）的片段。
- 支持规则切分与 AI 切分；AI 不可用时降级规则切分。
- 写入片段序号、总数、时间偏移与源镜头修订号。

**决策**：

- 片段超长、重叠、序号不连续：重试或修复。
- 无片段：`FAILED`。

### 5. `convert_prompt`：提示词生成

**处理**：

- 为每个片段生成正向提示词、负向提示词、音频意图与生成参数。
- 注入风格、连续性锚点与模板召回结果。
- 按目标模型适配提示词长度与结构。

**决策**：

- 空提示词、过短或过长提示词：重试或修复。
- 通过后返回 `VALID`，进入模型路由。

### 6. `route_model`：模型路由

**处理**：

- 抽取片段特征（关键文字、动作复杂度、一致性需求、风格、时长、首尾帧需求）。
- 按规则优先级匹配目标模型与生成模式（文生视频 / 图生视频）。
- 为图生视频生成首帧、运动与首帧指令字段。

**决策**：

- 路由是确定性步骤；失败只告警并继续，不阻断主流程。
- 提示词为空时 `FAILED`。

### 7. `audit_quality`：质量审查

**处理**：

- 规则审查覆盖场景、角色、对白、动作、时长、提示词、音频、风格、镜头、片段与连续性等维度。
- 可选 LLM 审查增强。
- 产出 `QualityReport` 风格的评分、状态与违规项。

**决策映射**：

| 审计状态 | 决策 |
| --- | --- |
| `PASSED` | `SUCCESS` |
| `MINOR_ISSUES`（≤ 3 项） | `VALID` |
| `MINOR_ISSUES`（> 3 项） | `NEEDS_REPAIR` |
| `MODERATE_ISSUES` / `MAJOR_ISSUES` | `NEEDS_REPAIR`；无自动策略时记录后继续 |
| `CRITICAL_ISSUES` | 可重试则 `NEEDS_RETRY`，否则 `NEEDS_HUMAN` |
| `FAILED` 且分数 ≥ 80 | `VALID` |
| `FAILED` 且分数 60–80 | 可重试则 `NEEDS_RETRY` |
| `NEEDS_HUMAN` | `NEEDS_HUMAN`；`auto` 模式转为重试 |

### 8. `continuity_check`：连续性检查

**处理**：

- 六类检查：角色、场景、动作、风格、时间、道具。
- 生成修复参数并判断可修复来源阶段。
- 维护跨轮外观基线，避免把本轮首片段与上轮末片段误比较。

**决策**：

- 无问题：`SUCCESS`。
- 已准备修复参数：直接返回来源阶段节点名（如 `segment_shot`），回到上游修复。
- 存在严重问题或修复重试耗尽：`NEEDS_HUMAN`。
- 只剩不可自动修复的结构性问题：`VALID` 并记录告警。

## 控制节点

### 9. `human_intervention`：人工干预

- 支持三种模式：`interactive`（控制台）、`callback`（回调）、`auto`（自动决策）。
- 等待超时默认 300 秒；超时会按 `CONTINUE` 处理。
- 决策集合：`CONTINUE`、`APPROVE`、`RETRY`、`REPAIR`、`ESCALATE`、`ABORT`、`EDIT_ASSET`。
- `ABORT` 是终态；`EDIT_ASSET` 会回到资产生成节点重建计划，不占用人工节点循环次数。
- 异步任务使用暂停/恢复协议，REST 通过审批接口提交决策。

### 10. `error_handler`：错误处理

- 汇总错误消息并按类型分类（数据、循环、模型、超时等）。
- 根据可恢复性选择：重试、修复、人工干预或中止。
- 重试带延迟与退避，避免瞬时故障放大。
- 连续失败会转入人工，而不是无限重试。

### 11. `loop_check`：循环检查

- 检查全局循环是否超限，并在达到 80% 时发出预警。
- 根据当前阶段推进到下一个业务节点。
- 全局循环上限为 `max_total_loops × 2`，默认 `20 × 2 = 40`。

### 12. `generate_output`：结果收口

- 组装 `FilmPlan`，写入角色、场景、镜头、片段、提示词、路由、质量、连续性、来源与扩展。
- 执行契约校验；失败时进入错误处理。
- 输出兼容视图：`film_plan`、`script_analysis`、`shot_sequence`、`fragment_sequence`、`instructions`、`audit_report`、`asset_plan` 等。
- 将阶段推进到 `END`。

## 决策状态

| 状态 | 含义 | 典型路由 |
| --- | --- | --- |
| `SUCCESS` | 完全成功 | 下一节点 |
| `VALID` | 有小问题但可继续 | 下一节点 |
| `NEEDS_REPAIR` | 需要修复 | 来源阶段或修复节点 |
| `NEEDS_RETRY` | 需要重试 | 当前节点 |
| `NEEDS_HUMAN` | 需要人工 | 人工干预 |
| `NEEDS_ASSET_EDIT` | 人工已编辑资产 | 资产生成节点 |
| `FAILED` | 失败 | 错误处理 |
| `ABORT` | 中止 | 结束 |

## 循环与重试上限

| 节点 | 节点循环上限 | 阶段重试上限 |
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

- 节点超限时，镜头与片段节点转人工，其余节点转错误处理。
- 全局循环超限直接 `FAILED`。
- 连续性修复额外有 3 次修复重试上限。

## 注意事项与建议

- 各节点的循环与重试上限不同，调优时参照「循环与重试上限」表，而不是全局统一调大。
- `route_model` 是确定性步骤，失败只告警继续，但提示词为空会 `FAILED`；上游先保证提示词非空。
- 质量审查与连续性检查是修复回路的入口，`NEEDS_REPAIR` / `NEEDS_HUMAN` 的阈值直接决定重跑成本。
- 全局循环上限为 `max_total_loops × 2`，达到 80% 会预警；不要绕开 `loop_check` 自行堆叠循环。
- 人工、错误、循环三个控制节点负责收敛，节点超限后镜头 / 片段节点转人工、其余转错误处理。

## 相关实现

- 图构建与条件边：`engine/community/workflow/workflow_pipeline.py`
- 节点实现：`engine/community/workflow/workflow_nodes.py`
- 决策规则：`engine/community/workflow/workflow_decision.py`
- 状态结构：`engine/community/workflow/workflow_state_types.py`
