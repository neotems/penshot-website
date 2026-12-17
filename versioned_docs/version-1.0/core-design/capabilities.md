---
title: "能力体系与协商"
sidebar_label: "能力体系与协商"
description: "PenShot 1.0 的 Capability 体系：能力声明、版本匹配、插件优先级、协商时机与失败语义。"
keywords: ["能力","Capability","能力协商","required_capabilities","CapabilityRequirement","插件能力","Stage"]
sidebar_position: 4
---

“能力”是 PenShot 对宿主与插件之间的稳定承诺：调用方声明“我需要什么能力”，运行时在真正执行前解析“由谁提供、哪个版本”。它不同于端口与 Stage——端口描述“依赖什么实现”，Stage 描述“如何执行”，能力描述“能否提供某项功能”。

## 使用场景

- 调用方在请求中声明 `required_capabilities`，要求运行前解析由谁提供、哪个版本。
- 插件提供能力时，需要能力声明、清单与宿主授权同时满足。
- 需要审计“最终用了谁”时，查看 `runtime.capability_resolution`。
- 需要把能力与 Stage 对齐时，参考社区基础能力表与 `STAGE_SPECS` 映射。

## 三个概念

| 概念 | 回答的问题 | 例子 |
| --- | --- | --- |
| 能力（Capability） | 能不能提供这项功能 | `script.parse.basic@1.0` |
| 端口（Port） | 依赖哪个实现接口 | `knowledge`、`cache` |
| Stage | 按什么契约执行 | `script_parser.process` |

能力可以映射到 Stage，但不要求一一对应；插件也可以提供不绑定 Stage 的纯增强能力。

## 社区基础能力

| 能力 ID | 版本 | Stage | 说明 |
| --- | --- | --- | --- |
| `script.parse.basic` | `1.0` | `script_parser` | 剧本解析 |
| `story.analyze.basic` | `1.0` | `shot_segmenter` | 分镜规划 |
| `storyboard.generate.basic` | `1.0` | `video_splitter` | 视频片段分割 |
| `prompt.optimize.basic` | `1.0` | `prompt_converter` | 提示词转换 |
| `quality.audit.basic` | `1.0` | `quality_auditor` | 规则质量审查 |
| `continuity.check.basic` | `1.0` | `continuity_checker` | 连续性与一致性检查 |

`COMMUNITY_CAPABILITY_IDS` 提供快速判断集合；新增社区能力必须同时更新 Stage 映射、能力声明与文档。

## 声明模型

### `CapabilitySpec`

| 字段 | 说明 |
| --- | --- |
| `capability_id` | 稳定 ID，小写字母开头并包含点 |
| `version` | 能力版本 |
| `description` | 可读描述 |
| `stage` | 可选，关联的 Stage |

### `CapabilityRequirement`

| 字段 | 说明 |
| --- | --- |
| `capability_id` | 能力 ID |
| `version` | 可选；为空表示任意版本 |

可读标签：

```text
script.parse.basic
script.parse.basic@1.0
```

字符串、`id@version` 标签与 `CapabilityRequirement` 对象可以混用；运行时会统一规范化。

### `CapabilityResolution`

| 字段 | 说明 |
| --- | --- |
| `capability_id` | 命中能力 |
| `version` | 实际版本 |
| `source` | `community` 或 `plugin` |
| `provider` | `community` 或插件 ID |

协商结果可以通过 `runtime.capability_resolution` 查看，便于审计“最终用了谁”。

## 协商规则

<div class="mermaid">flowchart TB
    A[能力要求] --&gt; B{插件提供?}
    B --&gt;|是且版本匹配| C[source=plugin]
    B --&gt;|是但版本不匹配| D[继续检查社区]
    B --&gt;|否| D
    D --&gt; E{社区提供?}
    E --&gt;|是且版本匹配| F[source=community]
    E --&gt;|是但版本不匹配| G[incompatible]
    E --&gt;|否| H{插件是否提供其他版本?}
    H --&gt;|是| G
    H --&gt;|否| I[missing]
    C --&gt; J[成功]
    F --&gt; J
    G --&gt; K[CapabilityNegotiationError]
    I --&gt; K</div>

关键行为：

- 优先级固定为 **插件提供 > 社区基础实现**。
- 版本匹配是**精确字符串匹配**，不做范围解析。
- 未指定版本时接受提供方的任意版本。
- 同一能力重复声明只协商一次。
- 插件版本不匹配时不会直接失败，会继续尝试社区实现。
- 缺失与不兼容会分别收集，错误信息同时列出。

## 失败语义

`CapabilityNegotiationError` 包含：

| 字段 | 说明 |
| --- | --- |
| `missing` | 完全没有任何提供方 |
| `incompatible` | 有提供方但版本不匹配 |

错误信息示例：

```text
缺少能力: story.longform.merge@2.0
能力版本不匹配: quality.audit.advanced@2.0 (插件可用: 1.0)
```

失败时机：

| 入口 | 时机 |
| --- | --- |
| `penshot.plan()` | 运行时构造阶段 |
| `TaskFactory.submit()` | 提交前，任务不会进入队列 |
| REST 异步 | 请求返回前 |
| REST 同步 | 执行前 |

这保证“能力不满足”不会等到执行到一半才暴露。

## 使用方式

### 同步 SDK

```python
import penshot

film_plan = penshot.plan(
    script,
    required_capabilities=[
        "script.parse.basic",
        "quality.audit.basic@1.0",
    ],
)
```

### 异步任务

```python
agent = create_penshot_agent()

task_id = agent.breakdown_script_async(
    script,
    required_capabilities=["continuity.check.basic@1.0"],
)
```

### `ShotConfig`

`ShotConfig.required_capabilities` 可以持久化能力要求：

```python
from penshot.config.shot_config import ShotConfig

config = ShotConfig(required_capabilities=["story.analyze.basic"])
```

任务提交时如果显式传入 `required_capabilities`，会覆盖配置中的值；否则使用配置值。

## 插件提供能力

插件在清单与运行时同时声明：

```json
{
  "plugin": {
    "plugin_id": "com.example.longform",
    "plugin_version": "1.0.0",
    "edition": "third-party",
    "capabilities": [
      {"capability_id": "story.longform.merge", "version": "2.0"}
    ]
  },
  "permissions": ["workflow.extend"]
}
```

```python
def capabilities(self):
    return (
        Capability(
            capability_id="story.longform.merge",
            capability_version="2.0",
            handler=self._merge,
            permissions=frozenset({"workflow.extend"}),
        ),
    )
```

要求：

- 清单中的能力必须与运行时 `capabilities()` 一致。
- 能力 ID 与版本在注册表中唯一。
- 插件必须获得对应权限，能力处理器才能被调用。
- 插件能力不要求绑定 Stage；需要替换执行逻辑时再使用 `stage_factory`。

## 能力与 Stage 的配合

<div class="mermaid">flowchart LR
    A[required_capabilities] --&gt; B[协商]
    B --&gt;|plugin| C[能力处理器]
    B --&gt;|community| D[社区 Stage]
    C --&gt; E[FilmPlan]
    D --&gt; E</div>

- 能力回答“是否可用”。
- `stage_factory` 回答“如何替换执行”。
- 两者可以独立使用：只声明能力不替换 Stage 也合法；只替换 Stage 不声明能力也合法。

## 版本策略

| 场景 | 行为 |
| --- | --- |
| 不写版本 | 接受任意版本 |
| 写 `@1.0` | 只接受精确 `1.0` |
| 社区升级到 `1.1` | `@1.0` 要求会失败 |
| 插件提供 `2.0` | `@1.0` 要求会继续尝试社区 |
| 插件与社区同版本 | 优先插件 |

如果未来需要范围匹配，应在端口层扩展，而不是在调用方自行解析版本。

## 调试

| 现象 | 排查 |
| --- | --- |
| 提交时报缺少能力 | 检查能力 ID 拼写与插件是否启用 |
| 版本不匹配 | 查看错误中的“可用版本” |
| 插件能力未命中 | 检查注册表授权与清单声明 |
| 社区能力未命中 | 确认能力是否在 `COMMUNITY_CAPABILITIES` |
| 想确认最终提供方 | 查看 `runtime.capability_resolution` |

## 注意事项与建议

- 能力 ID 必须小写字母开头并包含点，版本是精确字符串匹配，`@1.0` 不会匹配 `1.1`。
- 插件能力必须与清单声明一致，且宿主需在 `PluginRegistry` 中授权对应权限，否则能力处理器不会被调用。
- 缺失与不兼容能力会在任务进入队列前失败，直接在提交点处理 `CapabilityNegotiationError` 更稳妥。
- 插件提供的能力优先于社区实现；委托给插件前先核对版本，避免 `@1.0` 要求意外回落到社区。
- 新增社区能力要同步更新 Stage 映射、能力声明与文档；通过 `runtime.capability_resolution` 审计「最终用了谁」。

## 相关实现

- 能力声明与协商：`engine/ports/capabilities.py`
- Stage 契约：`engine/ports/stage.py`
- 运行时候选与协商：`engine/community/runtime.py`
- 任务提交前协商：`adapters/neotask/factory.py`
- 插件能力：`plugins/api/models.py`、`plugins/registry/registry.py`
