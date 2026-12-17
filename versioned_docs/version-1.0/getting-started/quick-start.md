---
title: "快速开始"
sidebar_label: "快速开始"
description: "安装 PenShot 1.0，配置 LLM，并通过 Python SDK、CLI、REST 或 MCP 完成第一次分镜规划。"
keywords: ["PenShot 安装","快速开始","Python SDK","CLI","REST","MCP","FilmPlan"]
sidebar_position: 2
---

本页给出一条最短路径：安装、配置、调用、看到 `FilmPlan`。

## 使用场景

- 第一次安装 PenShot 并跑通最小示例时，从环境要求、安装与配置 LLM 开始。
- 需要在 Python 中直接拿到 `FilmPlan` 时，使用同步 SDK 的 `penshot.plan()`。
- 需要排队、并发、批次或取消时，使用异步任务 SDK `PenshotFunction`。
- 需要通过命令行、HTTP 服务或 MCP 客户端调用时，参考对应的 CLI、REST 与 MCP 章节。

## 环境要求

- Python `>=3.10`
- 规则路径可离线运行；使用 LLM 路径时需要可访问所选模型服务
- REST 服务需要 FastAPI / Uvicorn；异步任务需要 NeoTask

## 安装

最小安装包含 LangGraph 与共享契约运行时：

```bash
pip install penshot
```

按使用方式追加可选依赖：

```bash
pip install "penshot[llm]"       # LLM Provider（OpenAI / DeepSeek / Qwen / Ollama 等）
pip install "penshot[task]"      # NeoTask 异步任务运行时
pip install "penshot[rest]"      # REST API
pip install "penshot[redis]"     # NeoTask Redis 任务存储
pip install "penshot[full]"      # 全量能力
```

:::info

`workflow` 是兼容别名，LangGraph 已经在核心依赖中，不需要额外安装。

:::

## 配置 LLM

配置优先级为 **环境变量 > YAML > 默认值**。嵌套键使用 `PENSHOT_` 前缀与 `__` 分隔：

```properties
PENSHOT_LLM__DEFAULT__BASE_URL=https://api.deepseek.com
PENSHOT_LLM__DEFAULT__API_KEY=sk-xxxxxxxx
PENSHOT_LLM__DEFAULT__MODEL_NAME=deepseek-chat
```

也可以复制仓库中的 `.env` 模板后填写。

支持的调用路径：

| 入口 | 是否使用 LLM | 说明 |
| --- | --- | --- |
| `penshot.plan()` | 否 | 同步入口固定走规则路径，不依赖 LLM 密钥 |
| `PenshotFunction` / REST / MCP | 是 | 使用 `ShotConfig` 中的 LLM 配置；调用失败时按阶段降级到规则实现 |

## 第一次调用：同步 SDK

`penshot.plan()` 是最直接的入口，返回通过契约校验的 `FilmPlan`：

```python
import penshot

film_plan = penshot.plan(
    """
    场景一 咖啡馆 清晨
    林然坐在靠窗的位置，手里捧着一本书，阳光落在书页上。
    林然（轻声）：今天的阳光真好。
    她抬头看向窗外，微微一笑。
    """,
    policy={
        "max_fragment_duration": 5.0,
        "prompt_length_min": 20,
        "prompt_length_max": 200,
        "language": "zh",
    },
)

print(film_plan.status)
print(film_plan.script.script_id)
print(film_plan.model_dump_json(by_alias=True, indent=2))
```

输出是契约化的 `FilmPlan`，主干长这样：

```json
{
  "schema": "penshot.film_plan",
  "status": "READY",
  "shots": [{ "shot_id": "shot_001", "duration_seconds": 4.63 }],
  "fragments": [{ "fragment_id": "fragment_001", "segment_index": 1 }],
  "prompts": [{ "prompt_id": "prompt_001", "target_id": "fragment_001" }]
}
```

完整输出与逐字段解读见[端到端示例](./end-to-end.md)。

常用 `policy` 字段：

| 字段 | 默认值 | 作用 |
| --- | --- | --- |
| `max_fragment_duration` | `5.0` | 单个片段的最大秒数 |
| `min_fragment_duration` | `1.0` | 单个片段的最小秒数 |
| `duration_split_threshold` | `5.5` | 超过该时长触发切分 |
| `prompt_length_min` | `20` | 提示词最小长度 |
| `prompt_length_max` | `200` | 提示词最大长度 |
| `max_total_loops` | `20` | 工作流最大循环次数 |
| `workflow_timeout` | `1800` | 工作流超时（秒） |
| `language` | `None` | 输出语言，`zh` / `en` |

## 异步任务 SDK

需要排队、并发、批次、取消或恢复时，使用 `PenshotFunction`：

```python
from penshot.sdk import create_penshot_agent

agent = create_penshot_agent(max_concurrent=5)

task_id = agent.breakdown_script_async(
    "场景一 咖啡馆 清晨\n林然坐在窗边读书。",
    callback=lambda result: print(result.task_id, result.status),
)

status = agent.get_task_status(task_id)
result = agent.wait_for_result(task_id, timeout=300)

print(result.success)
print(result.data["film_plan"]["schema_version"])
```

任务默认使用 SQLite 存储（`data/neotask.db`）。需要 Redis 时，在构造任务运行时时显式传入 `storage_type="redis"` 与 `redis_url`。

## CLI

```bash
penshot breakdown "场景一 咖啡馆 清晨\n林然坐在窗边读书。" --sync -o out.json
penshot status <task_id>
penshot result <task_id>
penshot batch -f scripts.txt --sync
penshot queue-status
```

启动服务：

```bash
penshot serve-rest --port 8000   # REST
penshot serve                    # MCP（stdio）
```

## REST

```bash
pip install "penshot[rest]"
penshot serve-rest --host 0.0.0.0 --port 8000
```

```bash
curl -X POST http://localhost:8000/api/v1/storyboard/sync \
  -H "Content-Type: application/json" \
  -d '{
    "script": "场景一 咖啡馆 清晨\n林然坐在窗边读书。",
    "language": "zh",
    "timeout": 300
  }'
```

交互式文档：`http://localhost:8000/docs`；健康检查：`http://localhost:8000/health`。

## MCP

```bash
pip install "penshot[task]"
penshot serve
```

MCP 客户端通过 stdio 启动该命令后，可以调用 `breakdown_script`、`get_task_status`、`get_task_result`、`cancel_task`、`list_tasks`、`get_queue_status`、`get_stats` 七个工具。

## 注意事项与建议

- `penshot.plan()` 固定走规则路径、不需要 LLM 密钥；只有任务 / REST / MCP 入口才使用 `ShotConfig` 中的 LLM 配置。
- 密钥通过环境变量或 `.env` 管理，优先级为环境变量 > YAML > 默认值，不要把密钥写进代码。
- 按需安装可选依赖；缺少对应 extra 时 REST 与异步任务会启动失败。
- `policy` 中的片段时长与提示词长度约束会互相校验，非法组合会立即抛错。
- 任务默认使用 SQLite 存储；需要 Redis 时显式传入 `storage_type="redis"` 与 `redis_url`。

## 下一步

- 看完整产物：[端到端示例](./end-to-end.md)
- 选接入方式：[入口选型](./entry-guide.md)
- 理解输出字段：[共享契约](../core-design/contracts.md)
- 查看完整接口：[集成指南](../integrations/integration.md)
- 处理长剧本：[窗口规划](../advanced/window-planning.md)
- 离线部署：[Docker 部署](./docker.md)
