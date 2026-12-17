---
title: "上下文与本地检索"
sidebar_label: "上下文与本地检索"
description: "PenShot 1.0 社区版的短期上下文、剧本知识库、提示词模板召回，以及知识/记忆端口边界。"
keywords: ["短期记忆","上下文","本地检索","词法召回","KnowledgePort","MemoryPort","剧本知识库"]
sidebar_position: 1
---

1.0 社区版不提供长期记忆与向量 RAG。它保留两类**请求内、可离线**的上下文能力：

1. 单次任务的工作记忆与阶段上下文。
2. 当前剧本的本地词法检索与提示词模板召回。

外部知识库与长期记忆通过 `KnowledgePort`、`MemoryPort` 由专业版或插件注入。

## 使用场景

- 需要单次任务内的工作记忆与阶段上下文时，使用按 `script_id` 隔离的短期记忆。
- 需要召回当前剧本的场景与角色时，依赖 `ScriptKnowledgeBase` 的本地词法检索。
- 需要在提示词生成时参考历史模板时，使用 `PromptTemplateManager` 的模板召回。
- 需要接入外部知识库或向量检索时，通过插件实现并注入 `KnowledgePort` / `MemoryPort`。

## 能力边界

| 能力 | 社区版 | 专业版 |
| --- | --- | --- |
| 单次任务短期上下文 | 支持 | 复用 |
| 当前剧本场景/角色检索 | 支持（JSON + 词法） | 可替换为向量检索 |
| 提示词模板召回 | 支持（词法） | 支持增强召回 |
| 中期摘要压缩 | 不支持 | 支持 |
| 长期记忆持久化 | 不支持 | 支持 |
| RAG / 向量库 | 不支持 | 支持 |
| 跨剧本知识共享 | 不支持 | 支持 |

## 短期工作记忆

内部 `MemoryManager` 按 `script_id` 隔离记忆，默认配置：

| 配置 | 默认值 | 说明 |
| --- | --- | --- |
| `short_term_size` | `20` | 短期记忆滑动窗口条数 |
| `short_term_ttl` | `3600` | 短期记忆存活时间（秒） |

层级：

| 层级 | 社区版状态 | 说明 |
| --- | --- | --- |
| `ephemeral` | 内部使用 | 当前会话瞬时信息 |
| `short_term` | 启用 | 单次请求的工作上下文 |
| `medium_term` | 关闭 | 摘要压缩，专业版能力 |
| `long_term` | 关闭 | 持久化与检索，专业版能力 |

工作流会在阶段推进时写入阶段记忆，供后续节点读取。`recall(query, k=3)` 返回短期上下文；没有命中时返回空列表，不影响主流程。

## 端口默认实现

| 端口 | 默认实现 | 行为 |
| --- | --- | --- |
| `KnowledgePort` | `EmptyKnowledge` | 永不存储、永不返回 |
| `MemoryPort` | `NoOpMemory` | 永不存储、永不返回 |

这意味着：

- 直接安装社区版时，不会产生任何外部知识或记忆依赖。
- 专业版通过插件 `ports()` 注入实现，核心代码无需修改。
- 未注入时调用检索接口是安全的空操作。

命名空间约定为 `script:<script_id>:<kind>`，社区写入与专业版召回必须使用同一函数 `script_namespace()`，避免跨版本不可见。

## 剧本知识库

`ScriptKnowledgeBase` 把解析后的剧本持久化为 JSON，用于后续场景召回。

### 存储结构

```text
data/knowledge/script_kb/
└── <sha256(script_id)[:24]>/
    ├── script.json
    └── documents.json
```

- 目录名是 `script_id` 的 SHA-256 前 24 位，避免非法字符。
- `script.json` 保存解析结果摘要。
- `documents.json` 保存场景与角色文档。

### 文档内容

| 类型 | 文本组成 |
| --- | --- |
| 场景 | 场景 ID、地点、时间、描述、元素内容 |
| 角色 | 名称、性别、角色类型、描述 |

### 检索方式

社区版使用确定性词法评分，不依赖嵌入模型：

```text
score = 0.65 × 查询词覆盖率
      + 0.25 × Jaccard 重叠
      + 0.08 × 短语命中
      + 0.02 × 元数据命中
```

分词规则：

- 英文与数字按单词切分。
- 中文按单字 + 二元组切分。
- 排序稳定：分数降序，再按时间戳与 ID 升序。

`LocalRetriever` 默认 `top_k=5`、`threshold=0.0`。

## 提示词模板召回

`PromptTemplateManager` 为每个剧本维护模板缓存：

```text
data/knowledge/prompt_templates/<script_id>/templates_cache.json
```

召回规则：

| 配置 | 值 | 说明 |
| --- | --- | --- |
| 单片段召回数 | `2` | `PROMPT_TEMPLATE_RECALL_TOP_K` |
| 单次最大注入数 | `6` | `PROMPT_TEMPLATE_RECALL_MAX_INJECTED` |

- 只召回有 `prompt` 字段且不是旧格式的模板。
- 使用同一套词法排序，保证离线可复现。
- 模板按目标类型（片段、角色、场景）分别缓存。
- 支持从全局模板目录导入并按哈希去重。

模板召回结果会作为参考注入提示词生成，而不是直接覆盖生成结果。

## 工作流中的位置

<div class="mermaid">flowchart LR
    A[剧本解析] --&gt; B[写入剧本知识库]
    B --&gt; C[镜头/片段规划]
    C --&gt; D[模板词汇召回]
    D --&gt; E[提示词生成]
    E --&gt; F[质量与连续性审查]</div>

- 解析阶段写入知识库。
- 提示词阶段读取模板与场景召回。
- 质量与连续性阶段使用解析结果与一致性契约，不依赖长期记忆。

## 接入外部知识

专业版或私有部署可以：

1. 实现 `KnowledgePort.query/store/has`。
2. 通过插件 `ports()` 返回 `PortProvider(port_name="knowledge", ...)`。
3. 在宿主授权 `storage.read` / `storage.write` 后启用。

```python
from penshot.plugins import PortProvider


class MyKnowledge:
    def query(self, query, *, limit=5, metadata_filter=None, namespace="default"):
        return []

    def store(self, items, *, namespace="default"):
        return None

    def has(self, *, namespace="default"):
        return False


def ports(self):
    return (
        PortProvider(
            port_name="knowledge",
            factory=lambda: MyKnowledge(),
            permissions=frozenset({"storage.read", "storage.write"}),
        ),
    )
```

## 常见问题

| 问题 | 说明 |
| --- | --- |
| 为什么检索不到历史剧本？ | 社区版按 `script_id` 隔离，不跨剧本共享 |
| 为什么重启后记忆为空？ | 长期记忆未启用；只有 JSON 知识库会保留 |
| 能否使用向量库？ | 通过 `KnowledgePort` 注入，社区版不内置 |
| 模板召回为什么是 0 条？ | 检查模板是否有 `prompt` 字段、是否属于当前 `script_id` |
| 中文检索效果差？ | 词法检索依赖字面重叠；可在专业版使用向量检索 |

## 注意事项与建议

- 社区版不提供长期记忆与向量 RAG，跨剧本共享与摘要压缩属于专业版能力，不要在生产里假设它们可用。
- 默认端口是 `EmptyKnowledge` / `NoOpMemory`，未注入时检索是安全的空操作，不会报错也不会返回结果。
- 剧本知识库按 `sha256(script_id)[:24]` 命名目录，写入与召回要使用同一 `script_namespace()` 约定。
- 词法召回依赖字面重叠，中文检索效果有限；需要语义召回时通过 `KnowledgePort` 注入向量实现。
- 模板召回结果只作为参考注入，不覆盖生成结果；不要为了「命中」去改动生成提示词的主体。

## 相关实现

- 剧本知识库：`engine/community/retrieval/script_knowledge.py`
- 词法评分：`engine/community/retrieval/lexical.py`
- 提示词模板：`engine/community/retrieval/prompt_template_manager.py`
- 记忆管理：`engine/community/retrieval/memory/memory_manager.py`
- 端口：`engine/ports/knowledge.py`、`engine/ports/memory.py`
