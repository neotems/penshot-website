---
title: "接入适配层"
sidebar_label: "接入适配层"
description: "adapters 的五种接入方式、统一请求流、REST 入站治理与任务边界。"
keywords: ["adapters","接入层","SDK","CLI","REST","MCP","NeoTask","任务工厂"]
sidebar_position: 10
---

`adapters` 把外部协议转换为内部调用，不承载分镜业务规则。职责固定为四步：**解析请求、设置上下文、选择同步或任务执行、映射返回结构**。

## 使用场景

- 需要为新协议或新客户端提供统一入口时，复用同步门面或任务工厂，而不是复制执行逻辑。
- 通过 REST 对外暴露分镜能力时，依赖入站治理（配置清洗、SSRF 校验、语言校验）保护服务。
- 需要异步任务、人工审批、恢复与队列治理时，走 NeoTask 适配。
- 在 Python 脚本、命令行、编辑器 Agent 等不同调用方之间切换时，选择对应的接入方式。

## 组成

| 子目录 | 职责 |
| --- | --- |
| `adapters/sdk/` | 同步门面 `penshot.plan()` 与任务式客户端 `PenshotFunction` |
| `adapters/cli/` | 命令行入口，直接构造任务运行时，不走 HTTP |
| `adapters/rest/` | FastAPI 应用、路由、健康检查与请求模型 |
| `adapters/mcp/` | MCP stdio JSON-RPC 服务 |
| `adapters/neotask/` | 任务工厂、执行适配、人工协议与启动恢复 |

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

## 各入口行为

| 入口 | 关键行为 |
| --- | --- |
| SDK 同步 | 固定 `enable_llm=False`，不依赖密钥；不做配置清洗（受信调用方） |
| SDK 任务 | 使用 `ShotConfig`，支持 LLM、队列、回调、`script_id` 复用、优先级与批次 |
| CLI | 参数错误以退出码返回，任务错误以结构化结果输出 |
| MCP | 只处理 `tools/list` 与 `tools/call`，日志写 `stderr`，`wait=true` 直接走同步规划 |
| REST | 入站治理后转任务或同步执行，详见下节 |

## REST 入站治理

| 治理 | 实现 |
| --- | --- |
| 配置清洗 | `sanitize_shot_config` 重置检查点目录与数据库连接 |
| 批量清洗 | `sanitize_batch_config` 剔除基础设施字段并校验提供商 |
| 回调校验 | `validate_callback_url` 执行 SSRF 校验 |
| 语言校验 | 只允许 `zh` / `en` |
| 任务恢复 | 启动时恢复 2 小时内未完成任务 |

请求模型：`ProcessRequest`（异步）、`SyncProcessRequest`（同步）、`BatchProcessRequest`（批量）、`ApprovalRequest`（审批）。

### 路由分组

| 分组 | 路径 |
| --- | --- |
| 分镜 | `/storyboard`、`/storyboard/sync`、`/storyboard/batch`、`/storyboard/batch/sync` |
| 批次 | `/batch/status/{batch_id}`、`/batch/result/{batch_id}` |
| 任务 | `/status/{task_id}`、`/result/{task_id}`、`/task/{task_id}`、`/tasks` |
| 审批 | `/task/{task_id}/approval`、`/task/{task_id}/approve` |
| 运行时 | `/queue/status`、`/stats`、`/pending-tasks`、`/recover-tasks` |
| 基础 | `/health`、`/config`、`/languages` |

`/health` 与 `/api/v1/health` 都可用，交互文档在 `/docs`。回调经 SSRF 校验后才保存，使用固定 IP 出站并保留 Host 与 SNI；回调失败不改任务状态，只记错误。

## NeoTask 适配

| 存储 | 说明 |
| --- | --- |
| SQLite（默认） | `data/neotask.db`，进程重启后可恢复 |
| Redis | 需显式 `storage_type="redis"` 与 `redis_url` |
| 内存 | 显式选择，进程退出即丢失 |

启动恢复 `startup_with_recovery`：初始化任务工厂 → 查询未完成任务 → 恢复 2 小时内可恢复的任务 → 输出队列统计。

人工协议：工作流请求决策时任务进入 `waiting`，审批提交后重新入队并从检查点恢复；`intervention_id` 防止旧响应覆盖新干预。

## 错误映射

| 层 | 错误形态 |
| --- | --- |
| SDK 同步 | 异常 |
| SDK 任务 | `PenshotResult.success=False` + `error` |
| REST | HTTP 状态码 + JSON |
| MCP | JSON-RPC error |
| CLI | 退出码 + 文本/JSON |

## 边界

- 不实现分镜规则，不直接修改 `FilmPlan`，只做视图映射。
- 不绕过契约校验；请求配置必须经 harness 清洗。
- 新接入方式优先复用 `CommunityRuntime` 或 `TaskFactory`，不要复制执行逻辑。

## 注意事项与建议

- SDK 同步固定 `enable_llm=False` 且不做配置清洗，仅面向受信调用方；对外暴露请走 REST / MCP。
- 回调经 SSRF 校验后才保存，回调失败不会改动任务状态；生产环境应把回调目标收敛到可信地址。
- Redis 任务存储不是默认值，需显式传入 `storage_type="redis"` 与 `redis_url`；仅启动 Redis 容器不会切换存储。
- 各入口错误形态不同（异常、错误码、JSON-RPC error），接入侧按错误映射表统一解析，避免误判成功 / 失败。
- 新增接入方式应复用 `CommunityRuntime` 或 `TaskFactory`，不要绕过契约校验或复制执行逻辑。
