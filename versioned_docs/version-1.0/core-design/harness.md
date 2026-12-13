---
title: "执行治理层（harness）"
sidebar_label: "执行治理层"
description: "PenShot 1.0 的 harness：请求上下文、人工决策转换、环境变量信任边界、请求配置清洗与 SSRF 防护。"
keywords: ["harness","上下文","人工决策","安全","SSRF","环境变量","请求清洗","可观测性"]
sidebar_position: 8
---

`harness` 不实现分镜业务，也不负责编排。它解决“执行过程中如何安全地拿上下文、处理人工输入、约束外部配置”这三类横切问题。

## 模块划分

| 子目录 | 职责 |
| --- | --- |
| `harness/context/` | 请求级上下文变量 |
| `harness/human/` | 人工决策模型、转换器与增强上下文 |
| `harness/security/` | 环境变量引用、请求配置清洗、SSRF 防护 |
| `harness/ports.py` | 检查点与可观测性扩展端口（定义在 `engine/ports/harness.py`） |

## 请求上下文

`harness/context/shot_context.py` 只依赖标准库 `contextvars`，不依赖 Web 框架：

| 变量 | 作用 |
| --- | --- |
| `script_id_ctx` | 当前剧本 ID |
| `user_id_ctx` | 当前用户 ID |
| `session_id_ctx` | 当前会话 ID |

使用原则：

- 适配层在请求入口设置上下文，业务层只读。
- 同步入口与异步任务各自设置，避免线程/协程间串值。
- 上下文缺失时返回 `None`，不抛异常。
- 该模块禁止 import FastAPI、Starlette 等框架。

## 人工决策

### 内部枚举

`HumanDecisionType` 定义 8 种基础类型：

| 类型 | 含义 |
| --- | --- |
| `CONTINUE` | 继续 |
| `APPROVE` | 批准 |
| `RETRY` | 重试 |
| `ADJUST` | 调整 |
| `FIX` | 修复 |
| `OPTIMIZE` | 优化 |
| `ESCALATE` | 升级 |
| `ABORT` | 中止 |

### 转换器

`HumanDecisionConverter` 把外部输入标准化为 7 种标准决策，再映射到 `PipelineState`：

| 标准决策 | 接受的输入示例 | 映射状态 |
| --- | --- | --- |
| `CONTINUE` | `1`、`C`、`GO`、`OK`、`YES` | `success` |
| `APPROVE` | `2`、`A`、`PASS`、`ACCEPT` | `success` |
| `RETRY` | `3`、`R`、`RESTART`、`TRY_AGAIN`、`REPEAT` | `needs_retry` |
| `REPAIR` | `4`、`ADJUST`、`MODIFY`、`FIX`、`OPTIMIZE`、`ENHANCE` | `needs_repair` |
| `ESCALATE` | `5`、`E`、`MANAGER`、`SUPERVISOR`、`HELP` | `needs_human` |
| `ABORT` | `6`、`STOP`、`CANCEL`、`TERMINATE`、`Q` | `abort` |
| `EDIT_ASSET` | `7`、`ASSET_EDIT`、`编辑资产`、`资产编辑` | `needs_asset_edit` |

行为：

- 数字、英文缩写、中文短语都支持。
- 未知输入默认 `CONTINUE` 并记录告警，避免阻塞。
- 超时场景只允许 `CONTINUE` 与 `ABORT`。
- 重试次数耗尽时拒绝 `RETRY`。
- 转换历史会记录输入、决策、状态与时间。

### 增强上下文

`human_enhanced_converter` 在标准转换之上补充：

- 当前阶段、错误、重试次数与循环计数。
- 可选资产编辑列表。
- 审批上下文与超时标记。

REST 的 `intervention_id` 校验与 NeoTask 暂停/恢复协议都依赖这一层。

## 环境变量信任边界

`env_refs.py` 统一处理 `${VAR}` 引用：

| 规则 | 行为 |
| --- | --- |
| 非 `$` 开头 | 视为明文，原样返回 |
| 受信上下文 | 允许展开 `${VAR}`、`${VAR:default}`、`$VAR` |
| 非受信上下文 | 直接拒绝，防止外部请求读取宿主机环境 |
| 变量名 | 必须匹配 `^[A-Za-z_][A-Za-z0-9_]*$` |
| 掩码占位符 | `**********` 回读时视为空值 |

受信上下文只由本地配置加载（`settings.yaml` / `.env`）开启，通过 `trusted_env_expansion()` 管理，退出时自动复位。

## 请求配置清洗

外部请求可以提交 `ShotConfig`，但不能覆盖宿主基础设施：

| 字段 | 处理 |
| --- | --- |
| `checkpoint_dir` | 重置为服务端数据目录 |
| `postgres_uri` | 强制清空 |
| 批量 `config` 中的基础设施字段 | 直接剔除 |
| `llm` / `embed` / `image` | 校验提供商子项结构 |

提供商配置同时支持平铺与 `default` / `fallback` 嵌套结构；非法类型会抛出 `TypeError`，非法字段由 Pydantic 拒绝。

## SSRF 防护

`ssrf.py` 面向 `callback_url` 等外部出站请求，分三层：

<div class="mermaid">flowchart LR
    A[URL 静态校验] --&gt; B[DNS 解析与公网校验]
    B --&gt; C[固定已验证 IP 发起请求]</div>

### 静态校验

- 只允许 `http` / `https`。
- 拒绝 URL 中的认证凭据。
- 拒绝危险端口。
- 拒绝 `localhost`、`.local`、`.internal` 等内部主机名。
- 拒绝私网、回环、链路本地、多播、保留与元数据地址。
- 检查 IPv6 过渡机制中内嵌的 IPv4（mapped / 6to4 / Teredo / NAT64）。

### DNS 校验

- 在超时与并发上限内解析全部记录。
- 任一记录不是公网地址即拒绝。
- 防止 DNS Rebinding：实际 TCP 连接固定到已验证 IP，同时保留原始 Host 与 HTTPS SNI。

### 放行策略

`SsrfPolicy` 支持：

| 配置 | 作用 |
| --- | --- |
| `allow_private_networks` | 仅放宽 RFC1918 / ULA 私网，仍拒绝回环、链路本地与元数据 |
| `host_allowlist` | 精确放行特定主机名 |
| `dns_timeout` | DNS 超时 |
| `max_concurrent_lookups` | 并发解析上限 |

:::warning

不要为了“让回调能通”直接关闭 SSRF 校验。优先使用 `host_allowlist` 或受控网关，并限制回调地址来源。

:::

## 可观测性与检查点端口

虽然定义在 `engine/ports/harness.py`，这两个端口与 harness 的横切职责直接相关：

| 端口 | 说明 |
| --- | --- |
| `CheckpointStorePort` | 按任务创建/释放检查点视图 |
| `ObservabilityExporterPort` | 导出扁平事件字典；实现必须快速返回且不得抛异常 |
| `NoOpObservabilityExporter` | 社区默认，丢弃所有事件 |

## 与各层的交互

| 调用方 | 使用内容 |
| --- | --- |
| REST / MCP / CLI | 设置请求上下文、清洗配置、校验回调 URL |
| 工作流 | 读取上下文、暂停/恢复、审批转换 |
| 运行时 | 注入可观测性与检查点端口 |
| NeoTask | 人工决策协议与任务恢复 |

## 失败模式

| 场景 | 行为 |
| --- | --- |
| 非受信配置含 `${VAR}` | 拒绝并报错 |
| 环境变量名非法 | 拒绝并报错 |
| 回调 URL 指向私网 | 拒绝 |
| DNS 解析超时 | 拒绝 |
| 人工输入未知 | 默认 `CONTINUE` 并告警 |
| 超时后选择重试 | 判定非法，回退继续 |
| 观测导出器抛异常 | 不应发生；宿主会记录并继续 |

## 相关实现

- 上下文：`harness/context/shot_context.py`
- 人工决策：`harness/human/`
- 安全：`harness/security/env_refs.py`、`request_config.py`、`ssrf.py`
- 端口：`engine/ports/harness.py`
