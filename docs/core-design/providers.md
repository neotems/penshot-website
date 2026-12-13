---
title: "提供者层"
sidebar_label: "提供者层"
description: "PenShot 1.0 的 LLM 客户端工厂、缓存、文生图、模型适配器与资产生成提供者。"
keywords: ["providers","LLM 工厂","缓存","文生图","模型适配器","资产生成","Flux"]
sidebar_position: 7
---

`providers` 负责“如何调用外部能力”，不参与编排，也不直接决定业务流程。它提供 LLM、缓存、文生图、模型适配器与资产生成实现，通过端口或工厂被上层使用。

## 目录

| 子目录 | 职责 |
| --- | --- |
| `providers/llm/` | 各 LLM 客户端 |
| `providers/cache/` | LLM 缓存与自适应缓存 |
| `providers/image/` | 文生图客户端与注册表 |
| `providers/model_adapter/` | 模型能力、路由、提示词适配、首帧 |
| `providers/assets/` | 资产计划、资产生成与回填校验 |
| `providers/memory/` | 记忆相关提供者（如启用） |

## LLM 客户端工厂

`client_factory` 暴露：

| 函数 | 作用 |
| --- | --- |
| `get_supported_clients()` | 返回已注册客户端 |
| `get_client(provider, config)` | 创建底层客户端 |
| `get_llm_client(config)` | 按默认配置创建 LangChain 模型 |
| `get_llm_client_by_provider(...)` | 指定提供商 |
| `get_default_llm()` | 读取全局配置创建默认模型 |
| `set_llm_cache(port)` | 绑定 LLM 缓存端口 |
| `get_embedding_client(config)` | 创建嵌入模型 |

当前注册的提供商：

| 提供商 | 客户端 |
| --- | --- |
| `openai` | `OpenAIClient` |
| `deepseek` | `DeepSeekClient` |
| `qwen` | `QwenClient` |
| `ollama` | `OllamaClient` |

`providers/llm/huggingface_client.py` 存在，但当前工厂未注册，不应在文档或配置中当作可用提供商。

### 配置

`LLMBaseConfig` 关键字段：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `base_url` | 空 | OpenAI 兼容接口地址 |
| `api_key` | 空 | 支持 `${ENV_VAR}`，仅在受信配置加载上下文展开 |
| `model_name` | 空 | 模型名 |
| `timeout` | `60` | 请求超时 |
| `seed` | 随机 | 默认种子 |
| `response_format` | `json_object` | 结构化输出 |
| `temperature` | `0.1` | 采样温度 |
| `max_tokens` | `4096` | 最大输出 |
| `max_retries` | `3` | 最大重试 |
| `retry_delay` | `1` | 重试间隔 |
| `enable_thinking` | `False` | 思考模式开关 |

`LLMConfig` 支持 `default` 与 `fallback` 两组配置。未配置密钥时，智能体会降级到规则实现。

## 缓存

### `LLMCache`

| 配置 | 默认值 | 说明 |
| --- | --- | --- |
| `ttl_seconds` | `3600` | 条目存活时间 |
| `max_size` | `100` | 最大条目数 |

- 键由模型、提示词、温度等参数组合生成。
- 支持最小质量分数，低质量结果不会被复用。
- 超过容量按时间淘汰。

### `AdaptiveLLMCache`

面向“先候选、后确认”的流程：

| 方法 | 作用 |
| --- | --- |
| `get` / `set` | 读写候选结果 |
| `accept` | 标记为可复用 |
| `reject` | 标记为不可复用 |
| `get_stats` | 命中、接受、拒绝统计 |

`CachePort` 可以由插件替换；`CommunityRuntime` 会把当前端口注册为 LLM 全局缓存钩子。

## 文生图

`providers/image` 只生成**静态资产**，不生成视频。

| 组件 | 作用 |
| --- | --- |
| `BaseImageGenerationClient` | 统一请求、重试与落盘 |
| `FluxImageClient` | OpenAI 兼容的 Flux 客户端 |
| `IMAGE_CLIENT_REGISTRY` | 提供商注册表 |
| `image_client_factory` | 创建默认/兜底客户端 |

行为：

- 默认 `enabled=False`，不会发起真实调用。
- 未注册的提供商回退到 `flux` 并告警。
- `default` 创建失败时尝试 `fallback`。
- 输出目录为空时使用 `data_output/assets`。
- 返回 `ImageGenerationResult`，包含提供商、模型、路径与错误。

## 模型适配器

| 组件 | 作用 |
| --- | --- |
| `DefaultModelAdapter` | `ModelAdapterPort` 默认实现 |
| `capability_registry` | 内置模型能力与注册 |
| `model_router` | 特征抽取、规则匹配、时长兜底 |
| `first_frame_builder` | 首帧、运动与首帧指令 |
| `quality_gate` | 提示词与参数的适配质量检查 |

模型路由与首帧的完整行为见[模型路由](../advanced/model-routing.md)与[首帧与图生视频](../advanced/first-frame.md)。

## 资产生成

| 组件 | 作用 |
| --- | --- |
| `AssetGeneratorAgent` | 根据解析结果规划角色、场景、道具资产 |
| `execution_adapter` | 执行资产生成、回填清单与失败处理 |
| `asset_models` | `AssetPlan`、`AssetManifest`、绑定与状态 |
| `asset_ref_validation` | 资产引用与清单校验 |

资产生成的三种模式与交接流程见[资产计划与交接](../advanced/asset-handoff.md)。

## 选择与注入

<div class="mermaid">flowchart TB
    A[CommunityRuntime] --&gt; B{显式注入?}
    B --&gt;|是| C[使用调用方实现]
    B --&gt;|否| D{插件提供?}
    D --&gt;|是| E[使用插件端口]
    D --&gt;|否| F[社区默认实现]
    F --&gt; G[LLM / Cache / Image / Adapter / Assets]</div>

| 场景 | 建议 |
| --- | --- |
| 私有模型网关 | 自定义 `base_url` 与 `api_key`，或替换 `model_adapter` |
| 多租户缓存 | 注入自定义 `CachePort` |
| 完全离线 | `enable_llm=False`，不启用文生图 |
| 异步资产生成 | 使用 `asset_manifest` 回填，不在主流程等待 |
| 自定义模型能力 | `register_model()` 注册后配置路由规则 |

## 安全

- `api_key` 支持 `${ENV_VAR}`，但只在受信配置加载上下文展开；外部请求传入的引用会被拒绝。
- 密钥不会以明文写入日志或持久化；掩码占位符回读时视为空值。
- `callback_url` 与外部地址由 SSRF 校验统一处理。
- 文生图默认关闭，避免无意产生外部费用。

## 相关实现

- LLM 工厂：`providers/client_factory.py`
- 缓存：`providers/cache/`
- 文生图：`providers/image/`
- 模型适配：`providers/model_adapter/`
- 资产：`providers/assets/`
- 配置模型：`config/config_models.py`
