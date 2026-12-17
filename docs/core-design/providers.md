---
title: "提供者层"
sidebar_label: "提供者层"
description: "providers 的 LLM 工厂、缓存、文生图、模型适配器与资产生成的职责与常用配置。"
keywords: ["providers","LLM 工厂","缓存","文生图","模型适配器","资产生成","Flux"]
sidebar_position: 7
---

`providers` 负责“如何调用外部能力”，不参与编排，也不决定业务流程。它通过端口或工厂被上层使用。

| 子目录 | 职责 |
| --- | --- |
| `providers/llm/` | 各 LLM 客户端与客户端工厂 |
| `providers/cache/` | LLM 缓存与自适应缓存 |
| `providers/image/` | 文生图客户端与注册表 |
| `providers/model_adapter/` | 模型能力、路由、提示词适配、首帧 |
| `providers/assets/` | 资产计划、资产生成与回填校验 |

## 使用场景

- 需要选择 LLM 提供商并配置密钥、超时与重试时，使用 `providers/llm` 的客户端工厂。
- 需要缓存 LLM 结果或替换缓存实现时，使用 `LLMCache` / `AdaptiveLLMCache` 或注入自定义 `CachePort`。
- 需要显式生成角色、场景、道具静态资产时，启用文生图配置。
- 需要对接私有模型网关、完全离线或自定义模型能力时，参考注入与选择建议。

## LLM

已注册的提供商：

| 提供商 | 客户端 |
| --- | --- |
| `openai` | `OpenAIClient` |
| `deepseek` | `DeepSeekClient` |
| `qwen` | `QwenClient` |
| `ollama` | `OllamaClient` |

`providers/llm/huggingface_client.py` 存在但未注册，不要当作可用提供商。

`LLMBaseConfig` 常用字段：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `base_url` | 空 | OpenAI 兼容接口地址 |
| `api_key` | 空 | 支持 `${ENV_VAR}`，仅受信配置上下文展开 |
| `model_name` | 空 | 模型名 |
| `timeout` / `max_retries` | `60` / `3` | 请求超时与重试 |
| `temperature` / `max_tokens` | `0.1` / `4096` | 采样温度与最大输出 |
| `response_format` | `json_object` | 结构化输出 |

`LLMConfig` 支持 `default` 与 `fallback` 两组配置；未配置密钥时智能体自动降级到规则实现。

## 缓存

| 缓存 | 关键配置 | 行为 |
| --- | --- | --- |
| `LLMCache` | `ttl_seconds=3600`、`max_size=100` | 键由模型、提示词、温度等组合生成；支持最低质量分数；超容量按时间淘汰 |
| `AdaptiveLLMCache` | — | 先候选后确认：`get` / `set` / `accept` / `reject` / `get_stats` |

`CachePort` 可被插件替换，`CommunityRuntime` 会把当前端口注册为 LLM 全局缓存钩子。

## 文生图

只生成**静态资产**，不生成视频。

- 默认 `enabled=False`，不会发起真实调用。
- 未注册的提供商回退到 `flux` 并告警；`default` 创建失败时尝试 `fallback`。
- 输出目录为空时使用 `data_output/assets`。
- 返回 `ImageGenerationResult`，含提供商、模型、路径与错误。

## 模型适配与资产

| 组件 | 作用 |
| --- | --- |
| `DefaultModelAdapter` | `ModelAdapterPort` 默认实现 |
| `capability_registry` | 内置模型能力与注册 |
| `model_router` | 特征抽取、规则匹配、时长兜底 |
| `first_frame_builder` | 首帧、运动与首帧指令 |
| `AssetGeneratorAgent` | 规划角色、场景、道具资产 |
| `asset_ref_validation` | 资产引用与清单校验 |

路由与首帧见[模型路由](../advanced/model-routing.md)、[首帧与图生视频](../advanced/first-frame.md)；资产交接见[资产计划与交接](../advanced/asset-handoff.md)。

## 注入与选择

<div class="mermaid">flowchart TB
    A[CommunityRuntime] --&gt; B{显式注入?}
    B --&gt;|是| C[使用调用方实现]
    B --&gt;|否| D{插件提供?}
    D --&gt;|是| E[使用插件端口]
    D --&gt;|否| F[社区默认实现]</div>

| 场景 | 建议 |
| --- | --- |
| 私有模型网关 | 自定义 `base_url` 与 `api_key`，或替换 `model_adapter` |
| 多租户缓存 | 注入自定义 `CachePort` |
| 完全离线 | `enable_llm=False`，不启用文生图 |
| 异步资产生成 | 用 `asset_manifest` 回填，不在主流程等待 |
| 自定义模型能力 | `register_model()` 注册后配置路由规则 |

## 安全

- `api_key` 的 `${ENV_VAR}` 只在受信配置加载上下文展开，外部请求传入的引用会被拒绝。
- 密钥不写日志、不持久化；掩码占位符回读视为空值。
- `callback_url` 等外部地址统一走 SSRF 校验。
- 文生图默认关闭，避免无意产生外部费用。

## 注意事项与建议

- 密钥仅通过环境变量或受信配置注入，不要把 `${ENV_VAR}` 引用放在外部请求参数里，否则会被拒绝。
- 日志与持久化中不会保存密钥，回读掩码占位符得到空值，排查问题时不要依赖回读值判断是否配置成功。
- 私有网关场景优先使用自定义 `base_url` 与 `api_key`，确需特殊协议时再替换 `model_adapter`。
- 完全离线部署设置 `enable_llm=False` 并关闭文生图，确保不产生外部调用。
- 外部回调地址受 SSRF 校验，确认目标地址为公网可达，避免阻塞在主流程中。
- 模型路由与提供商配置变更后先在小样本剧本上验证，再放开批量任务。
