---
title: "Quick Start"
sidebar_label: "Quick Start"
description: "Install PenShot 1.0, configure an LLM, and complete your first storyboard planning pass through the Python SDK, CLI, REST, or MCP."
keywords: ["PenShot installation","quick start","Python SDK","CLI","REST","MCP","FilmPlan"]
sidebar_position: 2
---

This page gives you the shortest path: install, configure, invoke, and see `FilmPlan`.

## Use Cases

- When installing PenShot for the first time and running the minimal example, start with requirements, installation, and LLM configuration.
- When you need a `FilmPlan` directly in Python, use the synchronous SDK `penshot.plan()`.
- When you need queuing, concurrency, batches, or cancellation, use the async task SDK `PenshotFunction`.
- When calling from the command line, an HTTP service, or an MCP client, see the CLI, REST, and MCP sections.

## Requirements

- Python `>=3.10`
- The rule-based path can run offline; using the LLM path requires access to the selected model service
- The REST service requires FastAPI / Uvicorn; async tasks require NeoTask

## Installation

The minimal installation includes LangGraph and the shared contract runtime:

```bash
pip install penshot
```

Add optional dependencies according to how you use it:

```bash
pip install "penshot[llm]"       # LLM Provider (OpenAI / DeepSeek / Qwen / Ollama, etc.)
pip install "penshot[task]"      # NeoTask async task runtime
pip install "penshot[rest]"      # REST API
pip install "penshot[redis]"     # NeoTask Redis task storage
pip install "penshot[full]"      # All capabilities
```

:::info

`workflow` is a compatibility alias; LangGraph is already part of the core dependencies and does not need to be installed separately.

:::

## Configure the LLM

Configuration priority is **environment variables > YAML > defaults**. Nested keys use the `PENSHOT_` prefix and the `__` separator:

```properties
PENSHOT_LLM__DEFAULT__BASE_URL=https://api.deepseek.com
PENSHOT_LLM__DEFAULT__API_KEY=sk-xxxxxxxx
PENSHOT_LLM__DEFAULT__MODEL_NAME=deepseek-chat
```

You can also copy the `.env` template in the repository and fill it in.

Supported invocation paths:

| Entry | Uses LLM | Description |
| --- | --- | --- |
| `penshot.plan()` | No | The synchronous entry always uses the rule-based path and does not depend on an LLM key |
| `PenshotFunction` / REST / MCP | Yes | Uses the LLM configuration in `ShotConfig`; on failure, degrades to the rule-based implementation per stage |

## First call: synchronous SDK

`penshot.plan()` is the most direct entry and returns a contract-validated `FilmPlan`:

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

The output is a contract-shaped `FilmPlan`; its backbone looks like this:

```json
{
  "schema": "penshot.film_plan",
  "status": "READY",
  "shots": [{ "shot_id": "shot_001", "duration_seconds": 4.63 }],
  "fragments": [{ "fragment_id": "fragment_001", "segment_index": 1 }],
  "prompts": [{ "prompt_id": "prompt_001", "target_id": "fragment_001" }]
}
```

For the full output and a field-by-field reading, see [End-to-End Example](./end-to-end.md).

Common `policy` fields:

| Field | Default | Effect |
| --- | --- | --- |
| `max_fragment_duration` | `5.0` | Maximum seconds of a single fragment |
| `min_fragment_duration` | `1.0` | Minimum seconds of a single fragment |
| `duration_split_threshold` | `5.5` | Durations above this value trigger splitting |
| `prompt_length_min` | `20` | Minimum prompt length |
| `prompt_length_max` | `200` | Maximum prompt length |
| `max_total_loops` | `20` | Maximum number of workflow loops |
| `workflow_timeout` | `1800` | Workflow timeout (seconds) |
| `language` | `None` | Output language, `zh` / `en` |

## Async task SDK

When you need queueing, concurrency, batching, cancellation, or recovery, use `PenshotFunction`:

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

Tasks use SQLite storage by default (`data/neotask.db`). When you need Redis, explicitly pass `storage_type="redis"` and `redis_url` when constructing the task runtime.

## CLI

```bash
penshot breakdown "场景一 咖啡馆 清晨\n林然坐在窗边读书。" --sync -o out.json
penshot status <task_id>
penshot result <task_id>
penshot batch -f scripts.txt --sync
penshot queue-status
```

Start a service:

```bash
penshot serve-rest --port 8000   # REST
penshot serve                    # MCP (stdio)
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

Interactive documentation: `http://localhost:8000/docs`; health check: `http://localhost:8000/health`.

## MCP

```bash
pip install "penshot[task]"
penshot serve
```

After the MCP client starts this command over stdio, it can call the seven tools `breakdown_script`, `get_task_status`, `get_task_result`, `cancel_task`, `list_tasks`, `get_queue_status`, and `get_stats`.

## Notes and Recommendations

- `penshot.plan()` always takes the rule path and needs no LLM key; only task / REST / MCP entry points use the LLM configuration in `ShotConfig`.
- Manage keys via environment variables or `.env`; priority is environment variables > YAML > defaults, and never hard-code keys.
- Install optional dependencies as needed; REST and async tasks fail to start when the corresponding extra is missing.
- The fragment duration and prompt length constraints in `policy` are validated against each other; invalid combinations raise immediately.
- Tasks use SQLite storage by default; for Redis, explicitly pass `storage_type="redis"` and `redis_url`.

## Next steps

- See the full artifact: [End-to-End Example](./end-to-end.md)
- Choose a transport: [Choosing an Entry Point](./entry-guide.md)
- Understand the output fields: [Shared contract](../core-design/contracts.md)
- See the full interfaces: [Integration guide](../integrations/integration.md)
- Handle long screenplays: [Window planning](../advanced/window-planning.md)
- Offline deployment: [Docker deployment](./docker.md)
