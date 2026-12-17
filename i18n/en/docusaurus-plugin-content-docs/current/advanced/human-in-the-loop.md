---
title: "Human Intervention and Approval"
sidebar_label: "Human Intervention and Approval"
description: "Human decision modes, the seven decisions, the pause/resume protocol, and REST approval endpoints in PenShot 1.0."
keywords: ["human intervention","human approval","HITL","pause resume","APPROVE","EDIT_ASSET","intervention_id"]
sidebar_position: 5
---

When quality review, continuity repair, or error handling cannot converge automatically, the workflow enters the human intervention node. Human intervention in 1.0 is not "interrupting the script" but **pausing the task, waiting for a structured decision, and then routing according to that decision**.

## Use Cases

- When quality audit, continuity repair, or error handling cannot converge automatically, pause the workflow and wait for a structured decision.
- Use `interactive` for local debugging to choose decisions in the console, and `callback` when embedding into your own system.
- Use `auto` for automated tests or unattended scenarios to decide automatically by default policy.
- When async tasks need human gatekeeping, read the approval context and submit decisions through the REST approval endpoints.

## Three Modes

`ShotConfig.human_intervention_mode`:

| Mode | Behavior | Use Case |
| --- | --- | --- |
| `interactive` (default) | Prints context and options to the console and waits for input | Local debugging, single-machine deployment |
| `callback` | Calls a callback function provided by the host | Embedding in your own system |
| `auto` | Decides automatically according to the default policy | Automated testing, unattended operation |

The wait timeout is controlled by `human_intervention_timeout` and defaults to 300 seconds. A timeout is handled as `CONTINUE`.

## Seven Decisions

| Decision | Meaning | Routing |
| --- | --- | --- |
| `CONTINUE` | Continue the flow | Next node |
| `APPROVE` | Approve | Continue |
| `RETRY` | Re-execute the current stage | Current node |
| `REPAIR` | Repair according to repair parameters | Source stage |
| `ESCALATE` | Escalate | Human/error handling |
| `ABORT` | Abort | End |
| `EDIT_ASSET` | Edit asset prompts | Asset generation node |

### Special Decisions

- `ABORT` is a terminal state and takes precedence over loop limits; it is not marked as failed due to the node loop counter.
- `EDIT_ASSET` is a one-off correction that returns to the asset generation node to rebuild the plan and does not consume a human node loop iteration.
- An input decision is normalized first, then validated for applicability to the current context; an invalid decision falls back to `CONTINUE`.

## Console Example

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

You can enter the number directly or type the decision name.

## Pause/Resume for Asynchronous Tasks

REST, MCP, and the task-based SDK use NeoTask's pause/resume protocol:

<div class="mermaid">sequenceDiagram
    participant W as Workflow
    participant N as NeoTask
    participant C as Console/REST
    W-&gt;&gt;N: request_decision(context)
    N-&gt;&gt;N: set task to waiting, save checkpoint
    N--&gt;&gt;W: raise a suspension signal
    C-&gt;&gt;N: signal(task_id, decision)
    N-&gt;&gt;N: requeue the task
    N-&gt;&gt;W: resume from checkpoint
    W-&gt;&gt;W: route by decision</div>

- The task status becomes `waiting`.
- The approval context contains `intervention_id`, `signal`, the current stage, errors, and retry information.
- After an approval is submitted, the task is requeued and continues from the checkpoint.
- If the task has not actually entered `waiting` yet, the console bridge retries the submission briefly.

## REST Approval Endpoints

### Querying the Approval Context

```http
GET /api/v1/task/{task_id}/approval
```

Response:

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

A 404 is returned when the task is not `waiting`.

### Submitting an Approval

```http
POST /api/v1/task/{task_id}/approve
Content-Type: application/json

{
  "intervention_id": "intervention_001",
  "decision": "REPAIR"
}
```

A simplified protocol is also supported:

```json
{
  "intervention_id": "intervention_001",
  "response_type": "CONTINUE",
  "response_payload": {}
}
```

Behavior:

- When no decision field is provided, it defaults to `APPROVE`.
- A 409 is returned when `intervention_id` does not match the current intervention, preventing an old response from overriding a new intervention.
- A 400 is returned when the task is not `waiting`.
- A successful submission returns `accepted: true`, and the task is rescheduled.

### Editing Assets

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

After editing, the old `asset_ref` becomes invalid and the asset status returns to `pending`.

## Loops and Escalation

| Situation | Behavior |
| --- | --- |
| Human node loop limit exceeded | Hand off to error handling |
| Global loop limit exceeded | Fail |
| Approval timeout | Continue as `CONTINUE` |
| Approval response mismatch | Rejected, and the current intervention is preserved |
| Task already cancelled | Approval fails and the task is no longer woken up |

The human node allows only one decision by default, preventing an endless human loop.

## When to Use

- Quality review found critical issues that cannot be fixed automatically.
- Continuity repair retries are exhausted.
- Asset prompts need manual adjustment.
- Error handling requires business judgment.
- Production environments need human sign-off on key fragments.

## Notes and Recommendations

- `interactive` mode relies on console input and is only suitable for local debugging and single-machine deployments; use `auto` for unattended scenarios and `callback` when embedding into a system.
- Approval timeout is treated as `CONTINUE`, which may auto-release a pending decision when nobody is present; set a longer timeout or keep staff on duty for critical steps.
- Submitting an approval requires the current `intervention_id`, otherwise 409 is returned; do not cache and reuse old intervention IDs.
- `ABORT` is terminal and takes precedence over loop limits; `EDIT_ASSET` invalidates the old `asset_ref` and returns the asset to `pending`, so it must be regenerated.
- The human node allows only one decision by default to avoid infinite manual loops; multi-round gatekeeping should be orchestrated at the business layer.

## Related Implementation

- Human decision node: `engine/community/workflow/human_decision_intervention.py`
- Decision models: `harness/human/human_decision_models.py`
- NeoTask adapter: `adapters/neotask/human.py`
- REST endpoints: `adapters/rest/routes.py`
