---
title: "命令行工具（CLI）"
sidebar_label: "命令行工具（CLI）"
description: "PenShot 1.0 CLI 完整参考：安装、命令、参数、同步/异步模式、批量文件格式、输出与退出码。"
keywords: ["CLI","命令行","penshot","story-shot-agent","breakdown","batch","serve-rest","退出码"]
sidebar_position: 3
---

PenShot 提供命令行工具，适合本地调试、脚本批处理与快速启动服务。CLI 与 SDK 共用同一套规划引擎与 `FilmPlan` 契约。

## 使用场景

- 需要在本地快速验证剧本分镜且不依赖任务队列时，使用 `penshot breakdown --sync`。
- 需要后台批量处理多个剧本或文件时，使用 `breakdown`、`batch` 配合 `status` / `result` / `cancel`。
- 需要启动 REST 或 MCP 服务时，使用 `serve-rest` 与 `serve`。
- 需要查看队列与统计时，使用 `queue-status`。

## 安装与入口

```bash
pip install "penshot[task]"   # CLI + 异步任务 + MCP
pip install "penshot[rest]"   # 需要 serve-rest 时追加
```

安装后提供三个等价入口：

| 入口 | 说明 |
| --- | --- |
| `penshot` | 主命令 |
| `story-shot-agent` | 兼容别名，历史文档常用 |
| `vs-agent` | 兼容别名 |

另提供独立服务入口：

| 入口 | 说明 |
| --- | --- |
| `story-shot-agent-serve` | 直接启动 REST，等价于 `serve-rest` |

查看帮助与版本：

```bash
penshot --help
penshot -v
penshot breakdown --help
```

:::note

顶层 `-v/--version` 是版本；`breakdown -v/--verbose` 是详细输出，作用域不同。

:::

## 命令总览

| 命令 | 作用 | 是否依赖任务队列 |
| --- | --- | --- |
| `breakdown` | 单剧本分镜 | `--sync` 不依赖，其余依赖 |
| `status` | 查询任务状态 | 是 |
| `result` | 获取任务结果 | 是 |
| `cancel` | 取消任务 | 是 |
| `batch` | 批量分镜 | 是 |
| `queue-status` | 队列与统计 | 是 |
| `serve` | 启动 MCP（stdio） | 是 |
| `serve-rest` | 启动 REST | 是 |

## breakdown

```bash
penshot breakdown "场景一 咖啡馆 清晨\n林然坐在窗边读书。" -o result.json
penshot breakdown -f script.txt --sync -o result.json
penshot breakdown -f script.txt --wait --timeout 600
```

### 参数

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `script` | — | 剧本文本（位置参数） |
| `-f, --file` | — | 从 UTF-8 文件读取剧本；与 `script` 二选一 |
| `-o, --output` | — | 结果写入 JSON 文件 |
| `--language` | `zh` | `zh` / `en` |
| `--sync` | 关闭 | 同步模式，走 Native 流水线 |
| `--wait` | 关闭 | 异步提交后等待完成 |
| `--timeout` | `300` | `--wait` 的超时秒数 |
| `-v, --verbose` | 关闭 | 显示完整结果与更多镜头 |

### 三种模式

| 模式 | 行为 | 适用 |
| --- | --- | --- |
| 默认（异步） | 提交任务后立即返回 `task_id` | 后台批处理、先提交后查询 |
| `--wait` | 提交任务并轮询到完成 | 需要任务治理但想一次拿到结果 |
| `--sync` | 不经过任务队列，直接调用 `plan_to_breakdown` | 本地快速验证、无 NeoTask 环境 |

`--sync` 不依赖 LLM 配置，使用规则路径；`--wait` 与默认模式使用 `ShotConfig`，可启用 LLM。

### 输出

写入文件时：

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

| 字段 | 说明 |
| --- | --- |
| `task_id` | 任务或同步结果 ID |
| `success` | 是否成功 |
| `shots_count` | 镜头数量 |
| `total_duration` | 总时长（秒） |
| `shots` | 预览镜头；默认前 3 个，`--verbose` 前 10 个 |
| `full_result` | `--verbose` 时为完整数据，否则为 `null` |

未指定 `-o` 时只打印预览；`--verbose` 会额外打印完整 JSON。

## status

```bash
penshot status <task_id>
```

输出任务状态、阶段、进度、错误与时间信息。任务不存在时退出码为 1。

## result

```bash
penshot result <task_id>
penshot result <task_id> -o output.json
penshot result <task_id> --limit 20
```

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `task_id` | 必填 | 任务 ID |
| `-o, --output` | — | 写入 JSON |
| `--limit` | `10` | 预览镜头数量 |

任务不存在或未完成时退出码为 1。

## cancel

```bash
penshot cancel <task_id>
```

取消排队、执行中或等待审批的任务。

## batch

```bash
penshot batch -f scripts.txt --sync -o batch.json
penshot batch "剧本一" "剧本二" --wait
```

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `-f, --file` | — | 剧本列表文件 |
| `scripts` | — | 多个剧本文本（位置参数） |
| `-o, --output` | — | 输出文件 |
| `--language` | `zh` | `zh` / `en` |
| `--sync` | 关闭 | 同步批量 |
| `--wait` | 关闭 | 异步提交后等待 |
| `--timeout` | `600` | 超时秒数 |

`-f` 与位置参数不能同时使用。

### 批量文件格式

```text
# 每行一个剧本
深夜，客厅里，张三紧张地环顾四周。
清晨，咖啡馆，林然坐在窗边读书。
```

- UTF-8 编码。
- 每行一个剧本。
- 空行忽略。
- 以 `#` 开头的行视为注释。
- 每个剧本独立提交，不共享上下文。

## queue-status

```bash
penshot queue-status
```

输出：

| 字段 | 说明 |
| --- | --- |
| 队列长度 / 等待任务数 | 待执行任务 |
| 活跃任务数 | 执行中任务 |
| 最大并发数 | worker 并发 |
| 队列使用率 | 容量占比 |
| 总提交 / 完成 / 失败 / 取消 | 累计统计 |
| 平均等待时间 | 当前实现固定 0 |

## serve

```bash
penshot serve
```

以 stdio 启动 MCP 服务。日志写 `stderr`，协议数据走 `stdout`。客户端配置见 [MCP 服务](./mcp.md)。

## serve-rest

```bash
penshot serve-rest --host 0.0.0.0 --port 8000
story-shot-agent-serve --port 8080
```

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `--host` | `0.0.0.0` | 监听地址 |
| `--port` | `8000` | 监听端口 |

启动后：

- API：`http://localhost:8000/api/v1`
- Swagger：`http://localhost:8000/docs`
- 健康检查：`http://localhost:8000/health`

## 退出码

| 退出码 | 含义 |
| --- | --- |
| 0 | 成功 |
| 1 | 参数错误、文件不存在、任务失败、任务不存在、服务启动失败 |

CLI 的错误信息使用人类可读文本；需要机器消费时建议使用 `-o` 输出 JSON，或直接使用 REST/SDK。

## 环境与配置

CLI 读取与 SDK 相同的配置：

```properties
PENSHOT_LLM__DEFAULT__BASE_URL=https://api.deepseek.com
PENSHOT_LLM__DEFAULT__API_KEY=sk-xxxxxxxx
PENSHOT_LLM__DEFAULT__MODEL_NAME=deepseek-chat
```

- `--sync` 不需要 LLM 密钥。
- 默认模式使用任务运行时，默认任务存储为 SQLite（`data/neotask.db`）。
- 文件路径相对于当前工作目录；建议在项目根目录执行。

## 常见问题

| 现象 | 排查 |
| --- | --- |
| `command not found` | 确认已 `pip install` 且虚拟环境已激活 |
| `--sync` 与 `--wait` 同时使用 | 只选一种模式 |
| 批量文件没有任务 | 检查是否为空行或全部以 `#` 开头 |
| 结果文件缺少完整数据 | 加 `--verbose` |
| REST 启动失败 | 安装 `penshot[rest]`，检查端口占用 |
| 任务一直排队 | 用 `queue-status` 查看并发与队列 |

## 注意事项与建议

- `--sync` 与 `--wait` 互斥，只选一种模式；`-f` 与位置参数 `scripts` 也不能同时使用。
- `--sync` 不依赖 LLM 配置、不走任务队列；默认模式与 `--wait` 使用任务运行时与 `ShotConfig`。
- 顶层 `-v/--version` 是版本，`breakdown -v/--verbose` 是详细输出；结果文件默认只含前 3 个镜头预览，需要完整数据时加 `--verbose`。
- CLI 失败时退出码为 1，错误信息为人类可读文本；需要机器消费时用 `-o` 输出 JSON，或改用 REST / SDK。
- 文件路径相对于当前工作目录，建议在项目根目录执行；批量文件为 UTF-8，每行一个剧本，空行忽略、`#` 开头为注释。

## 相关文档

- [集成指南](./integration.md)
- [异步任务（NeoTask）](./neotask.md)
- [MCP 服务](./mcp.md)
- [Docker 部署](../getting-started/docker.md)
