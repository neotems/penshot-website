---
title: "运行时装配"
sidebar_label: "运行时装配"
description: "CommunityRuntime 如何解析端口、协商能力、选择引擎，并交给 CommunityEngine 构造 Stage。"
keywords: ["CommunityRuntime","端口","能力协商","StageFactory","ExecutionPort","装配"]
sidebar_position: 6
---

`CommunityRuntime` 是社区版的组合根。它把调用参数、端口实现、插件与执行器装配成一次可执行的规划用例。

## 使用场景

- 需要理解端口、能力与引擎如何装配成一次可执行规划时，查看 `CommunityRuntime` 装配流程。
- 需要在测试或私有部署中替换端口实现时，使用显式注入。
- 需要在请求中声明能力要求并审计最终提供方时，使用能力协商与 `capability_resolution`。
- 需要在 LangGraph 与 Native 之间选择或显式注入执行器时，参考引擎选择与执行器章节。

## 装配流程

<div class="mermaid">flowchart TB
    A[调用 penshot.plan] --&gt; B[解析 planning_engine 端口]
    B --&gt; C[构造 CommunityRuntime]
    C --&gt; D[解析 knowledge / memory / cache / model_adapter]
    C --&gt; E[能力协商]
    C --&gt; F[选择 PlanningEngine]
    F --&gt; G[CreateShotPlan]
    G --&gt; H[ExecutionPort 执行]
    H --&gt; I[LangGraph 或 Native]
    I --&gt; J[CommunityEngine 构造 Stage]</div>

## 端口解析优先级

每个端口都遵循同一规则：

```text
显式注入 > PluginRegistry 提供 > 社区默认实现
```

| 端口 | 默认实现 | 作用 |
| --- | --- | --- |
| `knowledge` | `EmptyKnowledge` | 知识检索与剧本知识库 |
| `memory` | `NoOpMemory` | 短期/长期记忆 |
| `cache` | `InMemoryCache` | LLM 与计算结果缓存 |
| `model_adapter` | `DefaultModelAdapter` | 模型能力与提示词适配 |
| `planning_engine` | 无（按 `pipeline` 选择） | 替换整条规划流程 |
| `workflow_factory` | `MultiAgentPipeline` | 异步任务工作流 |
| `human_decision` | `NeoTaskHumanDecisionPort` | 人工审批协议 |
| `stage_factory` | 无 | 包装或替换内置 Stage |
| `checkpoint_store` | 内置 SQLite/内存 | 检查点存储 |
| `observability_exporter` | 无 | 观测数据导出 |

显式注入适合测试与私有部署；插件提供适合可复用扩展；默认实现保证最小安装可运行。

## 能力协商

调用方可以在请求中声明能力要求：

```python
film_plan = penshot.plan(
    script,
    required_capabilities=["script.parse.basic", "quality.audit.basic@1.0"],
)
```

协商规则：

- 优先级：插件提供 > 社区基础实现。
- `capability_id` 不带版本表示任意版本；带 `@version` 表示精确匹配。
- 缺失能力在运行时构造阶段失败，避免执行到一半才报错。
- 协商结果可以通过 `runtime.capability_resolution` 查看。

社区基础能力：

| 能力 ID | 版本 | 对应 Stage |
| --- | --- | --- |
| `script.parse.basic` | 1.0 | 剧本解析 |
| `story.analyze.basic` | 1.0 | 分镜规划 |
| `storyboard.generate.basic` | 1.0 | 片段分割 |
| `prompt.optimize.basic` | 1.0 | 提示词转换 |
| `quality.audit.basic` | 1.0 | 质量审查 |
| `continuity.check.basic` | 1.0 | 连续性检查 |

## 引擎选择

`CommunityRuntime.plan` 接受 `pipeline`：

| 取值 | 行为 |
| --- | --- |
| `auto` | 有 `scene_range` 或 `continuity_context` 用 Native，否则 LangGraph |
| `langgraph` | 强制 LangGraph |
| `native` | 强制 Native |

`engine` 参数优先级最高：显式传入 `PlanningEngine` 时完全跳过默认选择。

## 执行器

`CreateShotPlan` 负责调用 `PlanningEngine.plan()`，并通过 `ExecutionPort` 控制执行位置：

- `InlineExecutionAdapter`：默认，在当前线程/事件循环执行。
- 自定义执行器：可以把执行放到线程池、进程池或远程运行时。

执行器只关心“在哪里执行”，不改变规划逻辑。

## Stage 装配

`CommunityEngine` 负责构造内置业务 Stage：

| Stage | 必需方法 |
| --- | --- |
| `script_parser` | `process` |
| `shot_segmenter` | `process` |
| `video_splitter` | `process` |
| `prompt_converter` | `process` |
| `quality_auditor` | `qa_process` |
| `continuity_checker` | `check_with_contract`、`check_all_continuity`、`take_snapshot`、`check_style_drift_with_guardian` |
| `continuity_repair_generator` | `generate_repair_params` |
| `style_guardian` | `initialize_style` |
| `asset_generator` | `plan_assets`、`generate_assets` |

插件提供 `stage_factory` 时：

1. 先构造内置 Stage。
2. 交给 `factory.create(stage, default)` 包装或替换。
3. 校验返回对象非空且具备全部必需方法。
4. 返回最终 Stage。

这样插件不需要 import 智能体私有实现，也不会破坏调用契约。

## 同步与异步装配差异

| 项目 | 同步 `penshot.plan()` | 异步 `PenshotFunction` |
| --- | --- | --- |
| 运行时 | `CommunityRuntime` | `TaskFactory` + `MultiAgentPipeline` |
| 任务治理 | 无 | NeoTask |
| 人工介入 | Native 无；LangGraph 支持 | 暂停/恢复 + 控制台/REST 审批 |
| LLM | 固定规则路径（`enable_llm=False`） | 使用 `ShotConfig` 的 LLM 配置 |
| 返回 | `FilmPlan` | `PenshotResult`，含 `film_plan` 与兼容视图 |

## 代码示例：显式注入端口

```python
from penshot import plan
from penshot.engine.ports.cache import InMemoryCache
from penshot.plugins import PluginRegistry

registry = PluginRegistry(granted_permissions={"network.connect"})
runtime_plan = plan(
    "场景一 咖啡馆 清晨\n林然坐在窗边读书。",
    plugin_registry=registry,
    required_capabilities=["script.parse.basic"],
)
```

## 注意事项与建议

- 端口解析优先级固定为「显式注入 > 插件 > 社区默认」，显式注入适合测试与私有部署。
- 能力要求带 `@version` 表示精确匹配；社区升级版本后旧的 `@1.0` 要求会失败，升级依赖要同步检查。
- `checkpoint_store` 默认 SQLite、不可用时降级内存；生产环境注意保证可写目录。
- 同步 `penshot.plan()` 固定走规则路径（`enable_llm=False`）、不需要密钥；需要 LLM 语义解析用任务入口。
- 插件提供 `stage_factory` 时先构造内置 Stage 再包装，返回对象必须非空且具备全部必需方法。

## 相关实现

- 运行时：`engine/community/runtime.py`
- Stage 工厂：`engine/community/engine.py`
- 端口词表：`engine/ports/registry.py`
- 能力协商：`engine/ports/capabilities.py`
- 执行器：`engine/execution.py`
