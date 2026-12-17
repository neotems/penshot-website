---
title: "智能体层"
sidebar_label: "智能体层"
description: "六个业务智能体的职责、LLM/规则双实现、降级策略、输出模型与协作边界。"
keywords: ["agents","智能体","剧本解析","镜头规划","片段切分","提示词生成","质量审查","连续性"]
sidebar_position: 6
---

`agents` 只负责业务能力，不负责编排、任务、持久化或接入。每个智能体都提供 **LLM 与规则两套实现**，由 `AgentMode` 选择：

| 模式 | 含义 |
| --- | --- |
| `AgentMode.LLM` | 调用语言模型，适合复杂语义 |
| `AgentMode.RULE` | 纯本地规则，可离线、可复现 |

模式不是硬开关：LLM 调用异常时会降级到规则实现；`penshot.plan()` 同步入口固定使用规则路径。

## 使用场景

- 需要解析剧本、规划镜头、切分片段、生成提示词或审查质量时，调用对应的业务智能体。
- 需要复杂语义处理时启用 `AgentMode.LLM`；需要离线、可复现的结果时使用 `AgentMode.RULE`。
- LLM 未配置或调用失败时，依赖降级策略自动回退到规则实现。
- 需要替换某个阶段的行为时，通过 `StageFactoryPort` 包装，而不是修改智能体内部逻辑。

## 智能体总览

| 智能体 | 输入 | 输出 | LLM 实现 | 规则实现 |
| --- | --- | --- | --- | --- |
| 剧本解析 | 原始文本 | `ParsedScript` | `LLMScriptParser` | `RuleScriptParser` |
| 镜头规划 | `ParsedScript` | `ShotSequence` | `LLMShotSegmenter` | `RuleShotSegmenter` |
| 片段切分 | 镜头序列 | `FragmentSequence` | `LLMVideoSplitter` | `RuleVideoSplitter` |
| 提示词生成 | 片段 + 解析 | `AIVideoInstructions` | `LLMPromptConverter` | `TemplatePromptConverter` |
| 质量审查 | 指令集 | `QualityReport` | `LLMQualityAuditor` | `RuleQualityAuditor` |
| 连续性检查 | 计划视图 + 契约 | `ContinuityCheckResult` | 规则 + 风格守护 | 规则 |

## 基础类

| 类 | 作用 |
| --- | --- |
| `BaseAgent` | 通用 LLM 初始化、JSON 解析、重试与错误处理 |
| `BaseLLMAgent` | 面向 LLM 的模板方法，统一 prompt 构建与结果校验 |
| `BaseRepairableAgent` | 带修复循环的智能体基类，最多按配置重试 |
| `AgentMode` | `llm` / `rule` 模式枚举 |
| `GenerationStatus` | `pending` / `generating` / `success` / `failed` / `needs_retry` |

基类只提供通用能力，不包含具体业务规则。

## 剧本解析

`ScriptParserAgent` 负责把文本转换为结构化剧本：

```text
原始文本
  → 场景标题识别
  → 角色、对白、动作、元素抽取
  → 天气、时间、音频上下文
  → ParsedScript
```

职责细节：

- LLM 解析失败、返回空或抛异常时，自动切换规则解析。
- 规则解析由 `scene_segmenter`、`element_builder`、`script_builder` 组合完成。
- 场景标题、角色名、对白格式都会做归一化。
- 解析结果用于构建一致性契约与剧本知识库。
- 解析失败会让工作流进入重试或人工，而不是返回空计划。

## 镜头规划

`ShotSegmenterAgent` 把场景拆成镜头：

| 能力 | 说明 |
| --- | --- |
| 叙事单元拆分 | 按动作、对白、情绪变化划分 |
| 时长估算 | 对白字数、动作复杂度、镜头类型 |
| 时长增强 | 可选的 LLM 增强，修正过短或过长镜头 |
| 镜头类型 | 中景、特写、全景、过肩等 |

规则实现保守、稳定；LLM 实现更擅长处理复杂叙事，但可能产出超出时长范围的镜头，因此需要增强与校验。

## 片段切分

`VideoSplitterAgent` 把镜头切分为可独立生成的片段：

- 默认最大 5 秒，最小 1 秒。
- 超过阈值（默认 5.5 秒）触发切分。
- 支持 AI 切分与规则切分。
- 写入 `segment_index`、`total_segments`、时间偏移与源镜头修订号。
- 保证片段按序号连续、时间轴首尾相接。

## 提示词生成

`PromptConverterAgent` 生成片段级生成指令：

| 子组件 | 作用 |
| --- | --- |
| `LLMPromptConverter` | 语义化提示词生成 |
| `TemplatePromptConverter` | 模板 + 规则拼装，离线可用 |
| `CameraBuilder` | 景别、机位、运动与相机参数 |
| `PromptTemplateManager` | 词法召回提示词模板 |

输出包括正向提示词、负向提示词、音频意图、时长、相机参数与资产引用。模板召回只作为参考注入，不覆盖生成结果。

## 质量审查

`QualityAuditorAgent` 先执行规则审查，再按配置决定是否使用 LLM 增强：

- 规则审查覆盖场景、角色、对白、动作、时长、提示词、音频、风格、镜头、片段与连续性。
- LLM 审查用于更细的语义判断，失败时规则结果仍然有效。
- 输出统一为 `QualityReport`：总分、状态、维度分数与发现项。
- 审查结论直接驱动 `audit_quality` 节点的决策。

详见[一致性与质量](./consistency.md)。

## 连续性

连续性由多个规则组件构成：

| 组件 | 职责 |
| --- | --- |
| `ContinuityGuardianChecker` | 角色、场景、动作、风格、时间、道具六类检查 |
| `ContinuityRepairGenerator` | 生成修复参数与来源阶段建议 |
| `PromptStyleGuardian` | 风格漂移检测与初始化 |
| 一致性契约 | 角色、场景、道具锚点 |

连续性检查不依赖 LLM，结果可复现；修复由编排层路由到来源阶段。

## 协作边界

<div class="mermaid">flowchart LR
    A[剧本解析] --&gt; B[镜头规划] --&gt; C[片段切分] --&gt; D[提示词生成] --&gt; E[质量审查] --&gt; F[连续性检查]
    A --&gt; G[一致性契约]
    G --&gt; C
    G --&gt; D
    G --&gt; F</div>

| 约束 | 说明 |
| --- | --- |
| 不直接调用工作流 | 智能体只处理输入并返回模型 |
| 不直接写 `FilmPlan` | 由投影函数统一组装 |
| 不直接访问任务队列 | 任务治理属于适配层 |
| 不依赖接入层 | 禁止 import `adapters` |
| 不吞掉业务错误 | 返回 `None` 或抛异常，由编排层决策 |

## 降级策略

| 场景 | 降级 |
| --- | --- |
| LLM 未配置 / `enable_llm=False` | 使用规则实现 |
| LLM 调用异常 | 规则实现兜底 |
| LLM 返回 JSON 解析失败 | 重试一次后转规则 |
| AI 切分失败 | 规则切分 |
| LLM 审查失败 | 规则审查 |
| 模板召回为空 | 跳过召回，继续生成 |

降级不是静默失败：会记录告警，并在质量报告中体现。

## 扩展方式

- 新增智能体：放在 `agents/<domain>/`，提供 LLM 与规则实现及工厂。
- 替换阶段：通过 `StageFactoryPort` 包装 `CommunityEngine` 创建的 Stage。
- 新增大模型：优先扩展 `providers` 与 `AgentMode.LLM` 实现，而不是修改规则实现。
- 不要在智能体内部直接构造 `FilmPlan` 或读写检查点。

## 注意事项与建议

- 智能体只处理输入并返回模型，不直接调用工作流、写 `FilmPlan`、访问任务队列或 import `adapters`，扩展时保持这些边界。
- `penshot.plan()` 同步入口固定使用规则路径；需要 LLM 语义解析时走任务入口并配置 LLM。
- 降级不是静默失败：LLM 调用异常、JSON 解析失败、AI 切分或审查失败都会回退到规则实现，并记录告警到质量报告。
- LLM 镜头规划可能产出超出时长范围的镜头，需要时长增强与校验；规则实现更保守稳定。
- 不要在智能体内部直接构造 `FilmPlan` 或读写检查点；新增智能体需同时提供 LLM 与规则实现及工厂。

## 相关实现

- 基础类：`agents/base/`
- 解析：`agents/script_parser/`
- 镜头：`agents/shot_planner/`
- 片段：`agents/storyboard_generator/`
- 提示词：`agents/prompt_generator/`
- 审查与连续性：`agents/quality_validator/`
