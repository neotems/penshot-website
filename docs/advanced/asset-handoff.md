---
title: "资产计划与交接"
sidebar_label: "资产计划与交接"
description: "PenShot 如何输出声明式资产计划、消费下游回填清单，并把资产引用挂回片段提示词。"
keywords: ["资产计划","asset_plan","asset_manifest","角色三视图","道具","场景锚点","下游接入"]
sidebar_position: 2
---

PenShot 的默认策略是**只声明资产，不生成资产**。下游可以按需生成角色三视图、道具静帧与场景锚点，再通过 `asset_manifest` 回填。这样资产生成与分镜规划可以独立演进。

## 使用场景

- 需要把角色三视图、道具静帧与场景锚点交给下游资产生成服务时，使用声明式资产计划（`plan` 模式）。
- 下游已生成资产时，通过 `asset_manifest` 回填 `asset_id` 与 `asset_ref`，让片段提示词带上真实引用。
- 需要在本地直接产出静态锚点时，显式启用文生图配置（`generated` 模式）。
- 人工审批中需要修正资产提示词时，通过 `EDIT_ASSET` 让旧引用失效并重建资产计划。

## 三种模式

| 模式 | 行为 |
| --- | --- |
| `plan` | 只输出资产规格与提示词，不调用任何生图 API（默认） |
| `manifest` | 消费下游回填清单，把 `asset_id` 绑定到真实 `asset_ref` |
| `generated` | 显式启用文生图配置后，本地生成静态资产并落盘 |

:::note

三种模式都只涉及**静态资产**，不包含视频生成。

:::

## 资产类型

| 类型 | `asset_type` | 说明 |
| --- | --- | --- |
| 角色三视图 | `character_sheet` | 正面、侧面、背面等视角 |
| 关键道具 | `prop` | 道具静帧，可带状态变体 |
| 场景锚点 | `scene` | 场景静帧，用于锁定地点、时间与光照 |

## 资产计划结构

`instructions.asset_plan` 与 `data["asset_plan"]` 使用同一结构：

```json
{
  "schema_version": "1.0",
  "task_id": "task_abc",
  "script_id": "script_001",
  "style_anchor": {
    "style": "cinematic",
    "palette": "warm"
  },
  "assets": [
    {
      "asset_id": "char_001",
      "asset_type": "character_sheet",
      "owner_name": "林然",
      "image_prompt": "25 岁女性，白色毛衣，长发，正面/侧面/背面三视图，干净背景",
      "negative_prompt": "blurry, distorted, extra fingers",
      "size": "1024x1024",
      "views": ["front", "side", "back"],
      "usage": {
        "characters": ["林然"],
        "scenes": ["咖啡馆"],
        "fragments": ["frag_001", "frag_002"]
      },
      "consistency": {
        "identity_lock": true,
        "preferred_view": "front",
        "seed": 123456
      },
      "state_variants": [],
      "status": "pending",
      "asset_ref": "",
      "metadata": {}
    }
  ],
  "created_at": "2026-12-13T06:00:00"
}
```

关键字段：

| 字段 | 作用 |
| --- | --- |
| `asset_id` | 规范资产标识，下游回填时使用 |
| `usage` | 声明资产被哪些角色/场景/片段使用，支持按需生成 |
| `consistency` | 身份锁定、优先视角、建议种子 |
| `state_variants` | 道具在不同片段中的状态，如 `crumpled → balled` |
| `status` | `pending` / `generated` / `failed` / `skipped` |
| `asset_ref` | 生成后的本地或下游引用 |

## 下游回填

下游完成资产生成后，构造 `AssetManifest`：

```json
{
  "schema_version": "1.0",
  "task_id": "task_abc",
  "script_id": "script_001",
  "generated_at": "2026-12-13T06:10:00Z",
  "bindings": [
    {
      "asset_id": "char_001",
      "view": "front",
      "asset_ref": "s3://bucket/assets/char_001_front.png",
      "model": "flux-1.1-pro",
      "seed": 123456,
      "checksum": "sha256:...",
      "source": "asset-worker",
      "generated_at": "2026-12-13T06:09:00Z",
      "revision": 1,
      "error": ""
    }
  ],
  "asset_id_map": {
    "char_001": "downstream_char_8891"
  }
}
```

回填规则：

- `bindings` 也可以写成 `assets`，系统会自动转换。
- `asset_id_map` 用于下游改名；解析时先查映射后的 ID，再回退到规范 ID。
- 未回填或生成失败的资产，`resolve_ref` 返回空字符串。
- 回填通过 `penshot.plan(..., asset_manifest=...)` 或任务提交参数传入。

## 资产引用如何进入结果

回填后，路由与提示词会带上资产引用：

- `model_route_plan.routes[*].asset_ref`
- `instructions.route_plan.adapted_packages[*].asset_ref`
- 图生视频模式下，`image_prompt`、`motion_prompt`、`first_frame_instruction` 会一并生成。

下游按 `asset_ref` 取图，再把首帧图交给图生视频模型。

## 人工编辑资产提示词

人工审批支持 `EDIT_ASSET`：

- 只允许修改 `image_prompt` 与 `negative_prompt`。
- 提示词变化后，旧的 `asset_ref` 失效，状态回到 `pending`。
- 资产节点会按新提示词重建计划。
- 编辑记录写入 `metadata`：`human_edited`、`edit_source`、`edit_revision`。

## 读取结果

任务结果同时提供：

| 路径 | 内容 |
| --- | --- |
| `data["film_plan"]` | 精简后的完整契约 |
| `data["asset_plan"]` | 资产计划 |
| `data["asset_manifest"]` | 回填清单（如有） |
| `data["instructions"]` | 兼容视图，含 `asset_plan`、`route_plan` |
| `data["asset_generation"]` | 资产生成报告（兼容字段） |

```python
result = agent.wait_for_result(task_id)
data = result.data

asset_plan = data["asset_plan"]
manifest = data["asset_manifest"]
packages = data["instructions"]["route_plan"]["adapted_packages"]

for package in packages:
    print(package["fragment_id"], package["mode"], package["asset_ref"])
```

## 建议的交接顺序

<div class="mermaid">flowchart LR
    A[PenShot 规划] --&gt; B[读取 asset_plan]
    B --&gt; C[下游生成资产]
    C --&gt; D[构造 asset_manifest]
    D --&gt; E[回填并重跑或继续]
    E --&gt; F[按 asset_ref 生成视频]</div>

1. 先生成一次计划，拿到 `asset_plan`。
2. 下游按 `usage` 只生成必要资产，避免全量浪费。
3. 生成完成后构造 `asset_manifest` 回填。
4. 下游按片段路由与 `asset_ref` 执行视频生成。

## 注意事项与建议

- 默认 `plan` 模式只输出资产规格与提示词，不调用任何生图 API；三种模式都只涉及静态资产，不包含视频生成。
- 未回填或生成失败的资产 `resolve_ref` 返回空字符串，下游需自行兜底，不要假设 `asset_ref` 一定存在。
- 回填时 `bindings` 也可以写成 `assets`；使用 `asset_id_map` 改名时，解析先查映射后的 ID 再回退到规范 ID。
- 人工 `EDIT_ASSET` 后旧 `asset_ref` 失效且状态回到 `pending`，下游不能继续复用旧引用。
- 下游应按 `usage` 只生成必要资产，避免全量生成浪费成本，再按 `asset_ref` 交接给视频生成。

## 相关实现

- 资产模型：`providers/assets/asset_models.py`
- 资产规划：`providers/assets/asset_generator_agent.py`
- 资产执行：`providers/assets/execution_adapter.py`
- 回填校验：`providers/assets/asset_ref_validation.py`
