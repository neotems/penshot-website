---
title: "执行治理层（harness）"
sidebar_label: "执行治理层"
description: "harness 解决的横切问题：请求上下文、人工决策转换、环境变量信任边界、请求配置清洗与 SSRF 防护。"
keywords: ["harness","上下文","人工决策","安全","SSRF","环境变量","请求清洗"]
sidebar_position: 8
---

`harness` 不实现分镜业务，也不负责编排。它处理执行过程中的三类横切问题：**安全地拿上下文、处理人工输入、约束外部配置**。

| 子目录 | 职责 |
| --- | --- |
| `harness/context/` | 请求级上下文变量 |
| `harness/human/` | 人工决策模型、转换器与增强上下文 |
| `harness/security/` | 环境变量引用、请求配置清洗、SSRF 防护 |

## 使用场景

- 适配层需要在请求入口设置 `script_id`、`user_id`、`session_id` 上下文时，使用 `harness/context`。
- 需要把控制台输入、英文缩写或中文短语统一为七种标准决策时，使用 `HumanDecisionConverter`。
- 需要约束外部请求提交的 `ShotConfig` 时，依赖请求配置清洗重置基础设施字段。
- 需要校验 `callback_url` 等出站地址时，依赖 SSRF 防护的静态校验与 DNS 校验。

## 请求上下文

`shot_context.py` 只依赖标准库 `contextvars`，含 `script_id_ctx`、`user_id_ctx`、`session_id_ctx`。

- 适配层在请求入口设置，业务层只读。
- 同步与异步各自设置，避免线程或协程间串值。
- 上下文缺失返回 `None`，不抛异常；该模块禁止 import Web 框架。

## 人工决策

`HumanDecisionConverter` 把数字、英文缩写、中文短语统一为 7 种标准决策：

| 标准决策 | 输入示例 | 映射状态 |
| --- | --- | --- |
| `CONTINUE` | `1`、`C`、`GO`、`OK` | `success` |
| `APPROVE` | `2`、`A`、`PASS` | `success` |
| `RETRY` | `3`、`R`、`RESTART` | `needs_retry` |
| `REPAIR` | `4`、`ADJUST`、`FIX`、`OPTIMIZE` | `needs_repair` |
| `ESCALATE` | `5`、`E`、`MANAGER` | `needs_human` |
| `ABORT` | `6`、`STOP`、`CANCEL`、`Q` | `abort` |
| `EDIT_ASSET` | `7`、`ASSET_EDIT`、`编辑资产` | `needs_asset_edit` |

- 未知输入默认 `CONTINUE` 并告警，避免阻塞。
- 超时场景只允许 `CONTINUE` 与 `ABORT`；重试耗尽时拒绝 `RETRY`。
- 转换历史记录输入、决策、状态与时间。

`human_enhanced_converter` 额外补充当前阶段、错误、重试次数、循环计数、资产编辑列表与审批上下文，REST 的 `intervention_id` 校验与 NeoTask 暂停/恢复都依赖它。

## 环境变量信任边界

`env_refs.py` 统一处理 `${VAR}`：

| 规则 | 行为 |
| --- | --- |
| 非 `$` 开头 | 视为明文原样返回 |
| 受信上下文 | 允许 `${VAR}`、`${VAR:default}`、`$VAR` |
| 非受信上下文 | 直接拒绝，防止外部请求读取宿主机环境 |
| 变量名 | 必须匹配 `^[A-Za-z_][A-Za-z0-9_]*$` |
| 掩码占位符 | `**********` 回读视为空值 |

受信上下文只由本地配置加载（`settings.yaml` / `.env`）开启，由 `trusted_env_expansion()` 管理，退出时自动复位。

## 请求配置清洗

外部请求可以提交 `ShotConfig`，但不能覆盖宿主基础设施：

| 字段 | 处理 |
| --- | --- |
| `checkpoint_dir` | 重置为服务端数据目录 |
| `postgres_uri` | 强制清空 |
| 批量 `config` 中的基础设施字段 | 直接剔除 |
| `llm` / `embed` / `image` | 校验提供商子项结构，非法类型抛 `TypeError` |

## SSRF 防护

`ssrf.py` 面向 `callback_url` 等出站请求，分三层：

<div class="mermaid">flowchart LR
    A[URL 静态校验] --&gt; B[DNS 解析与公网校验] --&gt; C[固定已验证 IP 发起请求]</div>

- **静态校验**：只允许 `http` / `https`；拒绝认证凭据、危险端口、`localhost` 与 `.local` / `.internal`、私网与元数据地址，以及 IPv6 过渡机制中内嵌的 IPv4。
- **DNS 校验**：在超时与并发上限内解析全部记录，任一非公网即拒绝；TCP 连接固定到已验证 IP，同时保留 Host 与 HTTPS SNI，防止 DNS Rebinding。

| 放行配置 | 作用 |
| --- | --- |
| `allow_private_networks` | 仅放宽 RFC1918 / ULA，仍拒绝回环、链路本地与元数据 |
| `host_allowlist` | 精确放行特定主机名 |
| `dns_timeout` / `max_concurrent_lookups` | DNS 超时与并发解析上限 |

:::warning

不要为了“让回调能通”关闭 SSRF 校验。优先用 `host_allowlist` 或受控网关，并限制回调地址来源。

:::

## 检查点与可观测性

`CheckpointStorePort` 按任务创建/释放检查点视图；`ObservabilityExporterPort` 导出扁平事件字典，实现必须快速返回且不得抛异常，默认 `NoOpObservabilityExporter` 丢弃所有事件。

## 失败模式

| 场景 | 行为 |
| --- | --- |
| 非受信配置含 `${VAR}` / 变量名非法 | 拒绝并报错 |
| 回调 URL 指向私网 / DNS 超时 | 拒绝 |
| 人工输入未知 | 默认 `CONTINUE` 并告警 |
| 超时后选择重试 | 判定非法，回退继续 |
| 观测导出器抛异常 | 宿主记录并继续 |

## 注意事项与建议

- `ObservabilityExporterPort` 实现必须快速返回且不得抛异常，耗时或阻塞逻辑应放到后台队列，避免拖慢主流程。
- 人工输入为未知值时默认 `CONTINUE` 并告警，接入侧应校验输入枚举，避免误操作被静默放过。
- 非受信配置中的 `${VAR}` 与非法变量名会被直接拒绝；不要把外部请求内容当作受信配置载入。
- 回调地址统一经过 SSRF 校验，部署时应避免依赖内网域名回调。
- 超时后的重试选择属于非法输入并回退继续，编排侧不要假设超时后一定会重试。
- 新增端口实现时应保持默认空实现（如 `NoOpObservabilityExporter`）可用，便于测试与最小部署。
