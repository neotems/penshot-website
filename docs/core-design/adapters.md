---
title: "接入适配层"
sidebar_label: "接入适配层"
description: "PenShot 1.0 的 adapters：Python SDK、CLI、REST、MCP 与 NeoTask 的职责、请求流与治理边界。"
keywords: ["adapters","接入层","SDK","CLI","REST","MCP","NeoTask","任务工厂","请求清洗"]
sidebar_position: 10
---

`adapters` 把外部协议转换为内部调用，不承载分镜业务规则。它的核心职责是：**解析请求、设置上下文、选择同步或任务执行、映射返回结构**。

## 组成

| 子目录 | 职责 |
| --- | --- |
| `adapters/sdk/` | 同步门面与任务式客户端 |
| `adapters/cli/` | 命令行入口 |
| `adapters/rest/` | FastAPI 应用、路由、健康检查与请求模型 |
| `adapters/mcp/` | MCP stdio JSON-RPC 服务 |
| `adapters/neotask/` | 任务工厂、执行适配、人工协议与恢复 |

## 请求流

<div class="mermaid">flowchart TB
    A[SDK / CLI / REST / MCP] --&gt; B[参数解析与校验]
    B --&gt; C[请求配置清洗]
    C --&gt; D{同步?}
    D --&gt;|是| E[CommunityRuntime / plan_to_breakdown]
    D --&gt;|否| F[TaskFactory]
    F --&gt; G[NeoTask 队列]
    G --&gt; H[MultiAgentPipeline]
    E --&gt; I[FilmPlan]
    H --&gt; J[PenshotResult + 兼容视图]</div>

## SDK

| 文件 | 作用 |
| --- | --- |
| `sdk/facade.py` | `penshot.plan()` 同步门面 |
| `sdk/client.py` | `PenshotFunction` 任务式客户端 |
| `sdk/types.py` | `PenshotResult` 与结果模型 |

行为：

- 同步门面固定 `enable_llm=False`，不依赖 LLM 密钥。
- 任务式客户端使用 `ShotConfig`，可启用 LLM、NeoTask 队列与回调。
- SDK 不做 REST 式配置清洗，因为它本身就是受信调用方。
- 任务式客户端支持 `script_id` 复用、优先级、批次与取消。

## CLI

| 命令 | 内部行为 |
| --- | --- |
| `breakdown` | 读取参数或文件，提交任务或同步规划 |
| `status` / `result` | 查询任务 |
| `cancel` | 取消任务 |
| `batch` | 批量提交 |
| `queue-status` | 队列状态 |
| `serve` | 启动 MCP |
| `serve-rest` | 启动 REST |

CLI 直接构造任务运行时，不经过 HTTP。参数错误以退出码返回，任务错误以结构化结果输出。

## REST

### 请求模型

| 模型 | 关键字段 |
| --- | --- |
| `ProcessRequest` | `script`、`style`、`config`、`callback_url`、`script_id`、`language`、`asset_manifest` |
| `SyncProcessRequest` | `script`、`script_id`、`language`、`config`、`timeout`、`asset_manifest` |
| `BatchProcessRequest` | `scripts`、`config`、`batch_id`、`language`、`asset_manifests` |
| `ApprovalRequest` | `intervention_id`、`decision` / `response_type`、`asset_edits` |

### 入站治理

| 治理 | 实现 |
| --- | --- |
| 配置清洗 | `sanitize_shot_config` 重置检查点目录与数据库连接 |
| 批量清洗 | `sanitize_batch_config` 剔除基础设施字段并校验提供商 |
| 回调校验 | `validate_callback_url` 执行 SSRF 校验 |
| 语言校验 | 只允许 `zh` / `en` |
| 上下文 | 设置 `script_id_ctx` |
| 任务恢复 | 启动时恢复 2 小时内未完成任务 |

### 路由分组

| 分组 | 路径 |
| --- | --- |
| 分镜 | `/storyboard`、`/storyboard/sync`、`/storyboard/batch`、`/storyboard/batch/sync` |
| 批次 | `/batch/status/{batch_id}`、`/batch/result/{batch_id}` |
| 任务 | `/status/{task_id}`、`/result/{task_id}`、`/task/{task_id}`、`/tasks` |
| 审批 | `/task/{task_id}/approval`、`/task/{task_id}/approve` |
| 运行时 | `/queue/status`、`/stats`、`/pending-tasks`、`/recover-tasks` |
| 基础 | `/health`、`/config`、`/languages` |

根路径 `/health` 与 `/api/v1/health` 都可用；交互文档在 `/docs`。

### 回调

- `callback_url` 通过 SSRF 校验后才会保存。
- 完成回调使用固定 IP 的出站请求，保留 Host 与 SNI。
- 回调失败不会改变任务最终状态，但会记录错误。

## MCP

| 文件 | 作用 |
| --- | --- |
| `mcp/server.py` | stdio JSON-RPC 循环与工具分发 |
| `mcp/__main__.py` | 模块入口 |

行为：

- 只处理 `tools/list` 与 `tools/call`。
- 日志写 `stderr`，避免污染协议输出。
- `wait=true` 绕过任务队列，直接走同步规划。
- 工具返回 `content[0].text` 的 JSON 字符串。

详见[MCP 服务](../integrations/mcp.md)。

## NeoTask

| 文件 | 作用 |
| --- | --- |
| `neotask/factory.py` | 构造任务工厂与存储 |
| `neotask/adapter.py` | 把 `MultiAgentPipeline` 适配为任务 |
| `neotask/human.py` | 人工暂停/恢复协议 |
| `neotask/init.py` | 全局任务工厂与启动恢复 |

### 存储

| 存储 | 说明 |
| --- | --- |
| SQLite（默认） | `data/neotask.db`，进程重启后可恢复 |
| Redis | 需要显式 `storage_type="redis"` 与 `redis_url` |
| 内存 | 显式选择，进程退出即丢失 |

### 启动恢复

`startup_with_recovery`：

1. 初始化任务工厂。
2. 查询未完成任务。
3. 恢复 2 小时内、仍可恢复的任务。
4. 输出队列与活跃任务统计。

### 人工协议

- 工作流请求决策时，任务进入 `waiting`。
- 审批提交后任务重新入队，从检查点恢复。
- `intervention_id` 防止旧响应覆盖新干预。
- 任务取消后审批失败，不再唤醒。

## 错误映射

| 层 | 错误形态 |
| --- | --- |
| SDK 同步 | 异常 |
| SDK 任务 | `PenshotResult.success=False` + `error` |
| REST | HTTP 状态码 + JSON |
| MCP | JSON-RPC error |
| CLI | 退出码 + 文本/JSON |

## 边界

- 适配层不实现分镜规则。
- 适配层不直接修改 `FilmPlan`，只做视图映射。
- 适配层不绕过契约校验。
- 请求配置必须经过 harness 清洗，不能直接信任外部字段。
- 新接入方式优先复用 `CommunityRuntime` 或 `TaskFactory`，不要复制执行逻辑。

## 相关实现

- SDK：`adapters/sdk/`
- CLI：`adapters/cli/`
- REST：`adapters/rest/`
- MCP：`adapters/mcp/`
- NeoTask：`adapters/neotask/`
