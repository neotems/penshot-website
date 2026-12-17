---
title: "检查点与恢复"
sidebar_label: "检查点与恢复"
description: "LangGraph 检查点的存储模式、目录结构、恢复边界，以及任务级恢复接口。"
keywords: ["检查点","Checkpoint","SQLite","MemorySaver","恢复","断点续跑"]
sidebar_position: 5
---

1.0 的恢复能力分两层：

1. **工作流检查点**：保存 LangGraph 状态，支持同一任务在中断后继续。
2. **任务级恢复**：由 NeoTask 记录任务状态，服务重启后重新排队或标记失败。

两者职责不同，不能互相替代。

## 使用场景

- 同一任务在节点异常后需要断点续跑时，依赖 LangGraph 检查点从最近状态继续。
- 服务重启后需要恢复未完成任务时，使用任务级恢复接口（`pending-tasks` / `recover-tasks`）。
- 需要控制检查点存储位置与保留数量时，配置 `checkpoint_mode`、`checkpoint_dir` 与 `max_checkpoints_per_script`。
- 人工审批暂停后恢复时，依赖检查点保存审批上下文。

## 检查点模式

`ShotConfig.checkpoint_mode` 支持三种取值：

| 模式 | 行为 |
| --- | --- |
| `auto`（默认） | 优先 SQLite；目录不可写或依赖缺失时降级内存 |
| `sqlite` | 强制尝试 SQLite；不可用时仍会安全降级 |
| `memory` | 只使用 `MemorySaver`，进程退出即丢失 |

降级条件：

- 未安装 `langgraph-checkpoint-sqlite`。
- 检查点目录无法创建或不可写。
- 初始化 SQLite 连接失败。

降级时会输出告警，不会阻断主流程。

## 目录结构

默认目录为 `data/checkpoints`，可通过 `checkpoint_dir` 修改：

```text
data/checkpoints/
└── <script_id>/
    └── task_<task_id>.db
```

- 每个任务一个 SQLite 文件。
- 启用 WAL 模式，同时可能产生 `-wal` / `-shm` 旁文件。
- `thread_id` 固定为 `<script_id>_<task_id>`。

## 配置

```python
from penshot.config.shot_config import ShotConfig

config = ShotConfig(
    checkpoint_mode="auto",
    checkpoint_dir="data/checkpoints",
    max_checkpoints_per_script=10,
)
```

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `checkpoint_mode` | `auto` | 存储模式 |
| `checkpoint_dir` | `data/checkpoints` | 检查点根目录 |
| `max_checkpoints_per_script` | `10` | 每个剧本保留的检查点文件数；`0` 表示不清理 |
| `postgres_uri` | `None` | 预留字段；当前版本会清空，不支持 PostgreSQL |

## 生命周期

<div class="mermaid">sequenceDiagram
    participant P as 工作流
    participant F as CheckpointerFactory
    participant C as WorkflowCheckpointer
    participant S as Saver
    P-&gt;&gt;F: get_or_create(script_id, task_id, config)
    F-&gt;&gt;C: 创建或复用
    C-&gt;&gt;C: 判定模式与目录
    C-&gt;&gt;S: get_saver()
    P-&gt;&gt;S: graph.invoke(state, config)
    P-&gt;&gt;C: cleanup_old_checkpoints()
    P-&gt;&gt;F: release(script_id, task_id)
    F-&gt;&gt;C: close()</div>

- 同一 `script_id + task_id` 复用同一实例，避免并发重复创建。
- 任务结束或异常时释放实例并关闭连接。
- 清理旧文件时会跳过当前文件与所有仍在使用中的文件。

## 能恢复什么

| 场景 | 是否可恢复 | 说明 |
| --- | --- | --- |
| 同一进程内节点异常后重跑 | 是 | 状态图可从最近检查点继续 |
| 进程崩溃后同一任务继续 | 取决于存储 | SQLite 可恢复；内存模式丢失 |
| 服务重启后未完成任务重新执行 | 是（任务级） | NeoTask 恢复未完成任务 |
| 修改代码或契约后继续旧检查点 | 不保证 | 状态结构可能不兼容，建议重新执行 |
| 人工审批暂停后恢复 | 是 | 异步任务使用暂停/恢复协议 |

:::warning

检查点保存的是工作流状态，不是最终交付物。恢复后仍会重新执行必要的校验。跨版本升级时，旧检查点可能因状态字段变化而不可用，生产环境建议在升级后清理旧检查点。

:::

## 任务级恢复

REST 提供任务恢复接口：

| 接口 | 作用 |
| --- | --- |
| `GET /api/v1/pending-tasks` | 查看未完成任务 |
| `POST /api/v1/recover-tasks` | 恢复未完成任务 |
| `GET /api/v1/tasks` | 分页查看任务 |
| `GET /api/v1/queue/status` | 查看队列状态 |

服务启动时，`startup_with_recovery` 会：

1. 初始化任务工厂。
2. 查询未完成任务。
3. 恢复 2 小时内、仍可恢复的任务。
4. 输出队列与活跃任务统计。

## 清理策略

- 每个剧本目录默认保留最近 10 个检查点文件。
- 按修改时间倒序保留，删除更旧的文件。
- WAL 与 SHM 旁文件会一并删除。
- 活跃实例对应的文件永不删除。

## 注意事项与建议

- 生产环境显式使用 `sqlite` 或确认 `auto` 下 `langgraph-checkpoint-sqlite` 已安装且目录可写，否则会静默降级到内存，进程退出即丢失。
- 不要把检查点当作最终交付物：恢复后仍会重新执行必要校验，交付结果以 `FilmPlan` 为准。
- 升级版本或修改状态结构后建议清理旧检查点文件，避免旧结构不兼容导致恢复失败。
- 合理设置 `max_checkpoints_per_script`，长跑任务过多时定期关注磁盘占用；活跃任务的检查点文件不会被清理。
- `postgres_uri` 为预留字段，当前版本不支持 PostgreSQL，不要依赖它做持久化。
- 需要跨重启继续任务时，同时启用任务级恢复（`startup_with_recovery` 与恢复接口），单靠工作流检查点不足以重新排队。

## 相关实现

- 检查点管理：`engine/community/workflow/workflow_checkpointer.py`
- 配置字段：`config/shot_config.py`
- 任务恢复：`adapters/neotask/init.py`
- 恢复接口：`adapters/rest/routes.py`
