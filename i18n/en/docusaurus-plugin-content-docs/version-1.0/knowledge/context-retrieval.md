---
title: "Context and Local Retrieval"
sidebar_label: "Context and Local Retrieval"
description: "Short-term context, the script knowledge base and prompt template recall in PenShot 1.0 Community Edition, plus the knowledge/memory port boundary."
keywords: ["short-term memory","context","local retrieval","lexical recall","KnowledgePort","MemoryPort","script knowledge base"]
sidebar_position: 1
---

PenShot 1.0 Community Edition does not provide long-term memory or vector RAG. It retains two kinds of **per-request, offline-capable** context capabilities:

1. Working memory and stage context for a single task.
2. Local lexical retrieval and prompt template recall for the current script.

External knowledge bases and long-term memory are injected by the Professional Edition or by plugins through `KnowledgePort` and `MemoryPort`.

## Use Cases

- When you need working memory and stage context within a single task, use short-term memory isolated by `script_id`.
- When you need to recall scenes and characters of the current script, rely on `ScriptKnowledgeBase` local lexical retrieval.
- When prompt generation should reference historical templates, use template recall in `PromptTemplateManager`.
- When integrating an external knowledge base or vector retrieval, implement and inject `KnowledgePort` / `MemoryPort` through a plugin.

## Capability boundaries

| Capability | Community Edition | Professional Edition |
| --- | --- | --- |
| Short-term context for a single task | Supported | Reused |
| Scene/character retrieval for the current script | Supported (JSON + lexical) | Can be replaced with vector retrieval |
| Prompt template recall | Supported (lexical) | Enhanced recall supported |
| Medium-term summary compression | Not supported | Supported |
| Long-term memory persistence | Not supported | Supported |
| RAG / vector store | Not supported | Supported |
| Cross-script knowledge sharing | Not supported | Supported |

## Short-term working memory

The internal `MemoryManager` isolates memory by `script_id`. Default configuration:

| Configuration | Default | Description |
| --- | --- | --- |
| `short_term_size` | `20` | Number of entries in the short-term memory sliding window |
| `short_term_ttl` | `3600` | Short-term memory time to live (seconds) |

Layers:

| Layer | Status in Community Edition | Description |
| --- | --- | --- |
| `ephemeral` | Used internally | Transient information for the current session |
| `short_term` | Enabled | Working context of a single request |
| `medium_term` | Disabled | Summary compression, a Professional Edition capability |
| `long_term` | Disabled | Persistence and retrieval, a Professional Edition capability |

The workflow writes stage memory as each stage progresses, for subsequent nodes to read. `recall(query, k=3)` returns the short-term context; when nothing matches it returns an empty list and the main flow is unaffected.

## Default port implementations

| Port | Default implementation | Behavior |
| --- | --- | --- |
| `KnowledgePort` | `EmptyKnowledge` | Never stores, never returns |
| `MemoryPort` | `NoOpMemory` | Never stores, never returns |

This means:

- Installing the Community Edition as-is produces no external knowledge or memory dependency.
- The Professional Edition injects implementations through the plugin `ports()`; no core code changes are required.
- When nothing is injected, calling the retrieval interface is a safe no-op.

Namespace conventions follow `script:<script_id>:<kind>`; writes in the Community Edition and recall in the Professional Edition must use the same function, `script_namespace()`, to avoid invisibility across versions.

## Script knowledge base

`ScriptKnowledgeBase` persists the parsed script as JSON for later scene recall.

### Storage layout

```text
data/knowledge/script_kb/
└── <sha256(script_id)[:24]>/
    ├── script.json
    └── documents.json
```

- The directory name is the first 24 characters of the SHA-256 of `script_id`, which avoids invalid characters.
- `script.json` stores a summary of the parsing result.
- `documents.json` stores scene and character documents.

### Document contents

| Type | Text composition |
| --- | --- |
| Scene | Scene ID, location, time, description, element content |
| Character | Name, gender, character type, description |

### Retrieval method

The Community Edition uses deterministic lexical scoring and does not rely on embedding models:

```text
score = 0.65 × query term coverage
      + 0.25 × Jaccard overlap
      + 0.08 × phrase hit
      + 0.02 × metadata hit
```

Tokenization rules:

- English and numbers are split by word.
- Chinese is split into single characters plus bigrams.
- Ordering is stable: score descending, then timestamp and ID ascending.

`LocalRetriever` defaults to `top_k=5` and `threshold=0.0`.

## Prompt template recall

`PromptTemplateManager` maintains a template cache for each script:

```text
data/knowledge/prompt_templates/<script_id>/templates_cache.json
```

Recall rules:

| Configuration | Value | Description |
| --- | --- | --- |
| Recall count per fragment | `2` | `PROMPT_TEMPLATE_RECALL_TOP_K` |
| Maximum injections per call | `6` | `PROMPT_TEMPLATE_RECALL_MAX_INJECTED` |

- Only templates that have a `prompt` field and are not in the legacy format are recalled.
- The same lexical ordering is used, so results are reproducible offline.
- Templates are cached separately by target type (fragment, character, scene).
- Importing from the global template directory is supported, with deduplication by hash.

Template recall results are injected into prompt generation as references; they do not directly overwrite the generated result.

## Position in the workflow

<div class="mermaid">flowchart LR
    A[Script parsing] --&gt; B[Write to script knowledge base]
    B --&gt; C[Shot/fragment planning]
    C --&gt; D[Template lexical recall]
    D --&gt; E[Prompt generation]
    E --&gt; F[Quality and continuity review]</div>

- The parsing stage writes to the knowledge base.
- The prompt stage reads template and scene recall results.
- The quality and continuity stage uses the parsing result and the consistency contract; it does not depend on long-term memory.

## Integrating external knowledge

The Professional Edition or a private deployment can:

1. Implement `KnowledgePort.query/store/has`.
2. Return `PortProvider(port_name="knowledge", ...)` through the plugin `ports()`.
3. Enable it after the host grants `storage.read` / `storage.write`.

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

## FAQ

| Question | Explanation |
| --- | --- |
| Why can't historical scripts be retrieved? | The Community Edition isolates by `script_id` and does not share across scripts |
| Why is memory empty after a restart? | Long-term memory is not enabled; only the JSON knowledge base persists |
| Can a vector store be used? | Inject one through `KnowledgePort`; the Community Edition does not include one |
| Why are 0 templates recalled? | Check whether the templates have a `prompt` field and belong to the current `script_id` |
| Is Chinese retrieval less effective? | Lexical retrieval depends on literal overlap; use vector retrieval in the Professional Edition |

## Notes and Recommendations

- The community edition provides no long-term memory or vector RAG; cross-script sharing and summary compression are Pro capabilities, so do not assume they are available in production.
- The default ports are `EmptyKnowledge` / `NoOpMemory`; without injection, retrieval is a safe no-op that neither raises nor returns results.
- The script knowledge base names directories by `sha256(script_id)[:24]`; writes and recalls must use the same `script_namespace()` convention.
- Lexical recall relies on literal overlap, so Chinese retrieval is limited; inject a vector implementation via `KnowledgePort` when semantic recall is needed.
- Template recall results are only injected as references and do not override generated results; do not alter the generated prompt body just to hit a template.

## Related implementation

- Script knowledge base: `engine/community/retrieval/script_knowledge.py`
- Lexical scoring: `engine/community/retrieval/lexical.py`
- Prompt templates: `engine/community/retrieval/prompt_template_manager.py`
- Memory management: `engine/community/retrieval/memory/memory_manager.py`
- Ports: `engine/ports/knowledge.py`, `engine/ports/memory.py`
