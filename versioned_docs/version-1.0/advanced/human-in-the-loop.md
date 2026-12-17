---
title: "人工介入与审批"
sidebar_label: "人工介入与审批"
description: "PenShot 1.0 的人工决策模式、七种决策、暂停恢复协议与 REST 审批接口。"
keywords: ["人工介入","人工审批","HITL","暂停恢复","APPROVE","EDIT_ASSET","intervention_id"]
sidebar_position: 5
---

当质量审查、连续性修复或错误处理无法自动收敛时，工作流会进入人工介入节点。1.0 的人工介入不是“打断脚本”，而是**暂停任务、等待一个结构化决策、再按决策路由**。

## 使用场景

- 质量审查、连续性修复或错误处理无法自动收敛时，暂停工作流并等待结构化决策。
- 本地调试时用 `interactive` 在控制台选择决策，嵌入自有系统时用 `callback`。
- 自动化测试或无人值守场景用 `auto` 按默认策略自动决策。
- 异步任务需要人工把关时，通过 REST 审批接口读取审批上下文并提交决策。

## 三种模式

`ShotConfig.human_intervention_mode`：

| 模式 | 行为 | 适用 |
| --- | --- | --- |
| `interactive`（默认） | 在控制台打印上下文与选项，等待输入 | 本地调试、单机部署 |
| `callback` | 调用宿主提供的回调函数 | 嵌入自有系统 |
| `auto` | 按默认策略自动决策 | 自动化测试、无人值守 |

等待超时由 `human_intervention_timeout` 控制，默认 300 秒。超时按 `CONTINUE` 处理。

## 七种决策

| 决策 | 含义 | 路由 |
| --- | --- | --- |
| `CONTINUE` | 继续流程 | 下一节点 |
| `APPROVE` | 批准通过 | 继续 |
| `RETRY` | 重新执行当前阶段 | 当前节点 |
| `REPAIR` | 按修复参数修复 | 来源阶段 |
| `ESCALATE` | 升级处理 | 人工/错误处理 |
| `ABORT` | 中止 | 结束 |
| `EDIT_ASSET` | 编辑资产提示词 | 资产生成节点 |

### 特殊决策

- `ABORT` 是终态，优先级高于循环限制，不会因为节点循环计数被判失败。
- `EDIT_ASSET` 是一次性修正动作，回到资产生成节点重建计划，不占人工节点循环次数。
- 输入的决策会先标准化，再验证是否适用于当前上下文；无效决策回退为 `CONTINUE`。

## 控制台示例

```text
AI视频生成系统 - 人工干预节点
任务ID: task_abc
当前阶段: AgentStage.AUDIT
错误: 2个
重试: 1/40

请选择下一步操作:
  [1] CONTINUE   - 继续流程（默认）
  [2] APPROVE    - 批准通过
  [3] RETRY      - 重新开始
  [4] REPAIR     - 修复问题
  [5] ESCALATE   - 升级处理
  [6] ABORT      - 中止流程
  [7] EDIT_ASSET - 编辑资产提示词
```

可以直接输入编号，也可以输入决策名称。

## 异步任务的暂停/恢复

REST、MCP 与任务式 SDK 使用 NeoTask 的暂停/恢复协议：

<div class="mermaid">sequenceDiagram
    participant W as 工作流
    participant N as NeoTask
    participant C as 控制台/REST
    W-&gt;&gt;N: request_decision(context)
    N-&gt;&gt;N: 任务置为 waiting，保存检查点
    N--&gt;&gt;W: 抛出挂起信号
    C-&gt;&gt;N: signal(task_id, decision)
    N-&gt;&gt;N: 任务重新入队
    N-&gt;&gt;W: 从检查点恢复
    W-&gt;&gt;W: 按决策路由</div>

- 任务状态变为 `waiting`。
- 审批上下文包含 `intervention_id`、`signal`、当前阶段、错误与重试信息。
- 提交审批后任务重新入队，从检查点继续。
- 如果任务尚未真正进入 `waiting`，控制台桥会短暂重试提交。

## REST 审批接口

### 查询审批上下文

```http
GET /api/v1/task/{task_id}/approval
```

响应：

```json
{
  "task_id": "task_abc",
  "status": "waiting",
  "signal": "human_approval",
  "context": {
    "intervention_id": "intervention_001",
    "stage": "audit_quality",
    "errors": ["..."],
    "retry_count": 1
  }
}
```

任务不在 `waiting` 时返回 404。

### 提交审批

```http
POST /api/v1/task/{task_id}/approve
Content-Type: application/json

{
  "intervention_id": "intervention_001",
  "decision": "REPAIR"
}
```

也支持简化协议：

```json
{
  "intervention_id": "intervention_001",
  "response_type": "CONTINUE",
  "response_payload": {}
}
```

行为：

- 未提供任何决策字段时默认 `APPROVE`。
- `intervention_id` 不匹配当前干预时返回 409，防止旧响应覆盖新干预。
- 任务不在 `waiting` 时返回 400。
- 提交成功后返回 `accepted: true`，任务重新调度。

### 编辑资产

```json
{
  "decision": "EDIT_ASSET",
  "asset_edits": [
    {
      "asset_id": "char_001",
      "image_prompt": "25 岁女性，黑色短发，深蓝色大衣，正面三视图，纯色背景",
      "negative_prompt": "blurry, extra fingers",
      "source": "human_intervention",
      "revision_id": "rev_002"
    }
  ]
}
```

编辑后旧 `asset_ref` 会失效，资产状态回到 `pending`。

## 循环与升级

| 情况 | 行为 |
| --- | --- |
| 人工节点循环超限 | 转错误处理 |
| 全局循环超限 | 失败 |
| 审批超时 | 按 `CONTINUE` 继续 |
| 审批响应不匹配 | 拒绝并保留当前干预 |
| 任务已取消 | 审批失败，不再唤醒 |

人工节点默认只允许一次决策，避免无限人工循环。

## 适用场景

- 质量审查发现严重问题但无法自动修复。
- 连续性修复重试耗尽。
- 资产提示词需要人工调整。
- 错误处理判断需要业务判断。
- 生产环境需要对关键片段做人工把关。

## 注意事项与建议

- `interactive` 模式依赖控制台输入，只适合本地调试与单机部署；无人值守场景用 `auto`，嵌入系统用 `callback`。
- 审批超时按 `CONTINUE` 处理，可能让待办在无人时自动放行；关键环节应设置更长的超时或人工值守。
- 提交审批时必须带上当前 `intervention_id`，否则返回 409；不要缓存并复用旧的干预 ID。
- `ABORT` 是终态且优先级高于循环限制；`EDIT_ASSET` 会使旧 `asset_ref` 失效并让资产回到 `pending`，需重新生成。
- 人工节点默认只允许一次决策，避免无限人工循环；需要多轮把关时应在业务层编排。

## 相关实现

- 人工决策节点：`engine/community/workflow/human_decision_intervention.py`
- 决策模型：`harness/human/human_decision_models.py`
- NeoTask 适配：`adapters/neotask/human.py`
- REST 接口：`adapters/rest/routes.py`
