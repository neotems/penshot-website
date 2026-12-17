---
title: "Command Line Tool (CLI)"
sidebar_label: "Command Line Tool (CLI)"
description: "The complete PenShot 1.0 CLI reference: installation, commands, parameters, synchronous/asynchronous modes, batch file format, output, and exit codes."
keywords: ["CLI","command line","penshot","story-shot-agent","breakdown","batch","serve-rest","exit code"]
sidebar_position: 3
---

PenShot provides a command line tool suited to local debugging, scripted batch processing, and quick service startup. The CLI and the SDK share the same planning engine and `FilmPlan` contract.

## Use Cases

- When you need to quickly validate a script breakdown locally without a task queue, use `penshot breakdown --sync`.
- When processing multiple scripts or files in the background, use `breakdown` and `batch` with `status` / `result` / `cancel`.
- When starting the REST or MCP service, use `serve-rest` and `serve`.
- When inspecting the queue and statistics, use `queue-status`.

## Installation and entry points

```bash
pip install "penshot[task]"   # CLI + async tasks + MCP
pip install "penshot[rest]"   # Add this when serve-rest is needed
```

Installation provides three equivalent entry points:

| Entry point | Description |
| --- | --- |
| `penshot` | Primary command |
| `story-shot-agent` | Compatibility alias, commonly used in legacy documentation |
| `vs-agent` | Compatibility alias |

A separate service entry point is also provided:

| Entry point | Description |
| --- | --- |
| `story-shot-agent-serve` | Starts REST directly; equivalent to `serve-rest` |

View help and version:

```bash
penshot --help
penshot -v
penshot breakdown --help
```

:::note

The top-level `-v/--version` prints the version; `breakdown -v/--verbose` enables verbose output. They have different scopes.

:::

## Command overview

| Command | Purpose | Depends on task queue |
| --- | --- | --- |
| `breakdown` | Storyboard for a single script | `--sync` does not; the others do |
| `status` | Query task status | Yes |
| `result` | Get task results | Yes |
| `cancel` | Cancel a task | Yes |
| `batch` | Batch storyboarding | Yes |
| `queue-status` | Queue and statistics | Yes |
| `serve` | Start MCP (stdio) | Yes |
| `serve-rest` | Start REST | Yes |

## breakdown

```bash
penshot breakdown "场景一 咖啡馆 清晨\n林然坐在窗边读书。" -o result.json
penshot breakdown -f script.txt --sync -o result.json
penshot breakdown -f script.txt --wait --timeout 600
```

### Parameters

| Parameter | Default | Description |
| --- | --- | --- |
| `script` | — | Script text (positional argument) |
| `-f, --file` | — | Reads the script from a UTF-8 file; mutually exclusive with `script` |
| `-o, --output` | — | Writes the result to a JSON file |
| `--language` | `zh` | `zh` / `en` |
| `--sync` | Off | Synchronous mode, using the Native pipeline |
| `--wait` | Off | Waits for completion after submitting asynchronously |
| `--timeout` | `300` | Timeout in seconds for `--wait` |
| `-v, --verbose` | Off | Shows the full result and more shots |

### Three modes

| Mode | Behavior | Suitable for |
| --- | --- | --- |
| Default (async) | Returns a `task_id` immediately after submitting | Background batch processing; submit first, query later |
| `--wait` | Submits the task and polls until completion | Cases that need task governance but want the result in one call |
| `--sync` | Bypasses the task queue and calls `plan_to_breakdown` directly | Quick local validation, environments without NeoTask |

`--sync` does not depend on LLM configuration and uses the rule path; `--wait` and the default mode use `ShotConfig` and can enable the LLM.

### Output

When writing to a file:

```json
{
  "task_id": "task_abc",
  "success": true,
  "shots_count": 4,
  "total_duration": 18.5,
  "shots": [],
  "full_result": null
}
```

| Field | Description |
| --- | --- |
| `task_id` | Task or synchronous result ID |
| `success` | Whether the run succeeded |
| `shots_count` | Number of shots |
| `total_duration` | Total duration (seconds) |
| `shots` | Preview shots; the first 3 by default, the first 10 with `--verbose` |
| `full_result` | Full data when `--verbose` is set, otherwise `null` |

Without `-o`, only the preview is printed; `--verbose` additionally prints the full JSON.

## status

```bash
penshot status <task_id>
```

Outputs the task status, stage, progress, errors, and timing information. The exit code is 1 when the task does not exist.

## result

```bash
penshot result <task_id>
penshot result <task_id> -o output.json
penshot result <task_id> --limit 20
```

| Parameter | Default | Description |
| --- | --- | --- |
| `task_id` | Required | Task ID |
| `-o, --output` | — | Writes to JSON |
| `--limit` | `10` | Number of preview shots |

The exit code is 1 when the task does not exist or has not completed.

## cancel

```bash
penshot cancel <task_id>
```

Cancels a task that is queued, running, or waiting for approval.

## batch

```bash
penshot batch -f scripts.txt --sync -o batch.json
penshot batch "剧本一" "剧本二" --wait
```

| Parameter | Default | Description |
| --- | --- | --- |
| `-f, --file` | — | File containing the list of scripts |
| `scripts` | — | Multiple script texts (positional arguments) |
| `-o, --output` | — | Output file |
| `--language` | `zh` | `zh` / `en` |
| `--sync` | Off | Synchronous batch |
| `--wait` | Off | Waits after submitting asynchronously |
| `--timeout` | `600` | Timeout in seconds |

`-f` and positional arguments cannot be used at the same time.

### Batch file format

```text
# One script per line
深夜，客厅里，张三紧张地环顾四周。
清晨，咖啡馆，林然坐在窗边读书。
```

- UTF-8 encoding.
- One script per line.
- Blank lines are ignored.
- Lines starting with `#` are treated as comments.
- Each script is submitted independently and does not share context.

## queue-status

```bash
penshot queue-status
```

Output:

| Field | Description |
| --- | --- |
| Queue length / waiting tasks | Tasks waiting to run |
| Active tasks | Tasks currently running |
| Maximum concurrency | Worker concurrency |
| Queue usage | Share of capacity in use |
| Total submitted / completed / failed / cancelled | Cumulative statistics |
| Average wait time | Fixed at 0 in the current implementation |

## serve

```bash
penshot serve
```

Starts the MCP service over stdio. Logs are written to `stderr`, and protocol data goes to `stdout`. For client configuration, see [MCP Service](./mcp.md).

## serve-rest

```bash
penshot serve-rest --host 0.0.0.0 --port 8000
story-shot-agent-serve --port 8080
```

| Parameter | Default | Description |
| --- | --- | --- |
| `--host` | `0.0.0.0` | Listen address |
| `--port` | `8000` | Listen port |

After startup:

- API: `http://localhost:8000/api/v1`
- Swagger: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`

## Exit codes

| Exit code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | Argument error, missing file, task failure, task not found, or service startup failure |

CLI error messages are human-readable text; when machine consumption is required, prefer `-o` to write JSON, or use REST/SDK directly.

## Environment and configuration

The CLI reads the same configuration as the SDK:

```properties
PENSHOT_LLM__DEFAULT__BASE_URL=https://api.deepseek.com
PENSHOT_LLM__DEFAULT__API_KEY=sk-xxxxxxxx
PENSHOT_LLM__DEFAULT__MODEL_NAME=deepseek-chat
```

- `--sync` does not require an LLM key.
- The default mode uses the task runtime, whose default task storage is SQLite (`data/neotask.db`).
- File paths are relative to the current working directory; running from the project root is recommended.

## FAQ

| Symptom | Troubleshooting |
| --- | --- |
| `command not found` | Confirm that `pip install` was run and the virtual environment is activated |
| `--sync` and `--wait` used together | Choose only one mode |
| The batch file produces no tasks | Check whether it is empty or every line starts with `#` |
| The result file lacks full data | Add `--verbose` |
| REST fails to start | Install `penshot[rest]` and check for port conflicts |
| Tasks keep queuing | Use `queue-status` to inspect concurrency and the queue |

## Notes and Recommendations

- `--sync` and `--wait` are mutually exclusive; pick only one mode. `-f` and positional `scripts` also cannot be used together.
- `--sync` needs no LLM configuration and bypasses the task queue; the default mode and `--wait` use the task runtime and `ShotConfig`.
- Top-level `-v/--version` prints the version, while `breakdown -v/--verbose` enables verbose output; the output file contains only the first 3 shots as a preview by default, so add `--verbose` for full data.
- CLI failures exit with code 1 and messages are human-readable; for machine consumption use `-o` to write JSON or switch to REST/SDK.
- File paths are relative to the current working directory, so run from the project root; batch files are UTF-8 with one script per line, ignoring blank lines and lines starting with `#`.

## Related documentation

- [Integration Guide](./integration.md)
- [Async Tasks (NeoTask)](./neotask.md)
- [MCP Service](./mcp.md)
- [Docker Deployment](../getting-started/docker.md)
