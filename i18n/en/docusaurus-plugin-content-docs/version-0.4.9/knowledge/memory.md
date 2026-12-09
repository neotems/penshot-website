---
title: "Memory System"
sidebar_label: "Memory System"
description: "Responsibilities, storage, writing and recall flows of PenShot's three memory layers: the unified BaseMemoryLayer KV, mid-term summary persistence, long-term vector capacity pruning and exact key hits, and the graceful degradation boundaries of Redis/Chroma."
keywords: ["memory system","short-term memory","mid-term memory","long-term memory","BaseMemoryLayer","Redis","Chroma","ScriptMemory","context"]
---

<p>PenShot's memory system stores task context and historical experience in three layers—short-term, mid-term and long-term: <code>MemoryManager</code> routes by script to <code>ScriptMemory</code>, which uniformly handles write dispatch, recall assembly and prompt formatting. All three layers inherit from <code>BaseMemoryLayer</code> and share the key-based KV access, persistence and statistics skeleton.</p>
<blockquote>
<p><strong>Scope</strong>: this page corresponds to the v0.4.9 source. The implementation lives in <code>knowledge/memory/</code>, configuration is injected through <code>MemoryConfig</code>, and the system is already wired into several workflow processing stages. Since 0.4.8 all three layers are unified under <code>BaseMemoryLayer</code>: key-based reads and writes, summary snapshot persistence, long-term memory capacity pruning and exact key hits are all connected; <code>EPHEMERAL</code> is still only a reserved enum value with no implementation.</p>
</blockquote>
<h2>Architecture and isolation</h2>
<p><code>MemoryManager</code> is a multi-script container that holds a <code>Dict[str, ScriptMemory]</code>; <code>ScriptMemory</code> is what actually holds the three layers of memory. The responsibility of <code>MemoryManager</code> is to route by <code>script_id</code> and to perform serialization and deserialization uniformly.</p>
<p>Within one process, memories of different scripts are invisible to each other: Redis keys carry a session_id, and both the Chroma collection and the file paths carry the <code>script_id</code>. Whether short-term memory survives a restart depends on whether a persistence directory is configured and whether Redis is available.</p>
<table>
<thead>
<tr>
<th style="text-align:left">Layer</th>
<th style="text-align:left">Class</th>
<th style="text-align:left">Storage medium</th>
<th style="text-align:left">Isolation key</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Short-term</td>
<td style="text-align:left"><code>ShortTermMemory</code></td>
<td style="text-align:left">Redis session history + in-process <code>deque</code>; degrades to a JSON file</td>
<td style="text-align:left"><code>message_store:penshot:memory:short_term_{...}</code></td>
</tr>
<tr>
<td style="text-align:left">Mid-term</td>
<td style="text-align:left"><code>MediumTermMemory</code></td>
<td style="text-align:left">LLM summary + <code>medium_summary.json</code></td>
<td style="text-align:left"><code>data/memory/{script_id}/</code></td>
</tr>
<tr>
<td style="text-align:left">Long-term</td>
<td style="text-align:left"><code>LongTermMemory</code></td>
<td style="text-align:left">Chroma vector store + <code>long_term_kv.json</code> sidecar</td>
<td style="text-align:left"><code>script_{script_id}_memory</code> collection</td>
</tr>
</tbody>
</table>

<div class="mermaid">classDiagram
    class BaseMemoryLayer {
        +config
        +script_id
        +set_value(key, value)
        +get_value(key, default)
        +has_value(key) bool
        +clear()
        +get_stats() Dict
        #_persist()
        #_clear_backend()
        #_delete_kv_file()
    }
    class MemoryManager {
        -llm: BaseLanguageModel
        -config: MemoryConfig
        -_script_memories: Dict~script_id, ScriptMemory~
        +set_script(script_id)
        +get_script(script_id) ScriptMemory
        +add(input_text, output_text, level, metadata, script_id)
        +add_stage(stage_name, content, metadata, script_id)
        +recall(query, level, k, script_id) MemoryContext
        +get(key, level, default, script_id)
        +get_list(key, level, script_id)
        +get_latest_deserialized(key, level, script_id)
        +search(query, k, level, script_id)
        +get_context_for_llm(query, max_tokens, script_id)
        +get_stats(script_id) Dict
        +clear_script(script_id)
        +clear_all()
    }
    class ScriptMemory {
        +short_term: ShortTermMemory
        +medium_term: MediumTermMemory
        +long_term: LongTermMemory
        +add(input_text, output_text, level, metadata)
        +add_stage(stage_name, content, metadata)
        +recall(query, level, k) MemoryContext
        +search(query, k, level)
        +get_stats() Dict
        +clear()
    }
    class MemoryContext {
        +short_term: List
        +medium_term: str
        +long_term: List
        +to_prompt(max_tokens) str
    }
    class MemoryConfig {
        +short_term_size: int
        +short_term_ttl: int
        +medium_term_max_tokens: int
        +long_term_enabled: bool
        +long_term_k: int
        +long_term_score_threshold: float
        +long_term_max_documents: int
        +embeddings: BaseEmbedding
    }
    class MemoryLevel {
        EPHEMERAL
        SHORT_TERM
        MEDIUM_TERM
        LONG_TERM
    }
    BaseMemoryLayer &lt;|-- ShortTermMemory
    BaseMemoryLayer &lt;|-- MediumTermMemory
    BaseMemoryLayer &lt;|-- LongTermMemory
    MemoryManager "1" --&gt; "*" ScriptMemory : isolated by script_id
    ScriptMemory --&gt; MemoryContext : produced by recall
    MemoryManager --&gt; MemoryConfig
    MemoryManager --&gt; MemoryLevel</div>

<p><code>BaseMemoryLayer</code> unifies only three things: key-based KV reads and writes (<code>set_value</code> / <code>get_value</code> / <code>has_value</code>), <code>clear()</code> to clean up the backend and persistence files, and the <code>get_stats()</code> statistics skeleton. Each layer's own <code>add</code> / <code>search</code> semantics remain in the subclasses and are not pushed down into the base class.</p>

<div class="mermaid">flowchart TB
    subgraph ShortTerm["Short-term memory (Short-Term)"]
        S1[Session history&lt;br/&gt;LangChain ChatMessageHistory]
        S2[Sliding window&lt;br/&gt;deque maxlen=20]
        S3["Redis optional&lt;br/&gt;message_store:penshot:memory:*"]
        S4[KV sidecar&lt;br/&gt;hit by input_text]
    end
    subgraph MediumTerm["Mid-term memory (Medium-Term)"]
        M1[Stage statistics summary]
        M2[Repair records]
        M_Compress[Compressed storage&lt;br/&gt;max_tokens=500]
        M_File[(medium_summary.json&lt;br/&gt;summary + KV in one file)]
    end
    subgraph LongTerm["Long-term memory (Long-Term)"]
        L1[Successful patterns]
        L2[Common issue patterns]
        L3[Reusable knowledge vectors]
        L_Vector["Chroma vector store&lt;br/&gt;collection: script_{script_id}_memory"]
        L_KV[(long_term_kv.json&lt;br/&gt;exact hit by key)]
    end
    subgraph Access["Unified access layer"]
        A_WM[WorkflowMemory&lt;br/&gt;read history and write archives across stages]
        A_MM[MemoryManager&lt;br/&gt;recall / get / add]
    end
    A_WM --&gt; A_MM
    A_MM --&gt; ShortTerm
    A_MM --&gt; MediumTerm
    A_MM --&gt; LongTerm
    style ShortTerm fill:#e3f2fd
    style MediumTerm fill:#fff3e0
    style LongTerm fill:#e8f5e9
    style Access fill:#fce4ec</div>

<h2>Short-term memory</h2>
<p>Short-term memory is a dual-track structure of "Redis first, in-memory degradation": in-process it maintains a sliding window with <code>deque(maxlen=20)</code>, while on the Redis side it stores sessions with <code>RedisChatMessageHistory</code> and <code>ttl=3600</code> seconds. The window is FIFO, not LRU; when the window is full, the oldest entry is pushed out from the head.</p>
<p>The session_id is derived deterministically from <code>script_id</code> (<code>short_term_{script_id[2:]}</code>) and no longer mixes in a timestamp, so the same session can be hit after a restart; the full Redis key is the <code>message_store:</code> prefix plus that session_id.</p>

<div class="mermaid">flowchart LR
    subgraph Input[Input stream]
        I1[Interaction 1] --&gt; I2[Interaction 2] --&gt; I3[...] --&gt; I4[Interaction 19] --&gt; I5[Interaction 20] --&gt; I6[Interaction 21]
    end
    subgraph Window[Sliding window deque maxlen 20]
        W1[Interaction 19] --&gt; W2[Interaction 20] --&gt; W3[Interaction 21]
    end
    I1 -.-&gt;|dropped automatically when exceeded| W1
    I4 &amp; I5 &amp; I6 --&gt; W1 &amp; W2 &amp; W3
    W1 &amp; W2 &amp; W3 --&gt; O[get_recent current context]</div>

<p>At initialization a single Redis liveness check runs (3-second connect timeout plus <code>ping()</code>). On failure it logs a <code>warning</code> and switches the whole layer to "memory + file" mode; if <code>term_persist_path</code> is configured, every <code>add()</code> also writes <code>short_term.json</code> synchronously, and after a restart <code>_load_from_file()</code> restores the window and restores the KV sidecar from <code>short_term_kv.json</code> by key.</p>
<p>Whether or not Redis is available, <code>add()</code> always writes KV with <code>input_text</code> as the key first, guaranteeing that <code>MemoryManager.get()</code> can hit by key; the writes to the message window and the Redis session history are wrapped in the same <code>try</code> block, and failures only log an <code>error</code> without raising.</p>
<p>The degradation decision only happens at instance construction. If Redis fails mid-run, the KV write for that interaction is still visible inside the process, but the message window and Redis session history are not persisted; subsequent writes keep failing until Redis recovers. There is currently no reconnect probe or compensation queue.</p>
<p>Short-term memory also has no "clear on task completion" hook. Exit relies on only two mechanisms: the 20-entry cap of the <code>deque</code> and the 1-hour Redis TTL. The in-memory mode has no automatic expiration.</p>
<h2>Mid-term memory</h2>
<p>Mid-term memory uses an LLM for rolling summarization: each write hands "existing summary + new content" to the model for fusion and generates new summary text. <code>medium_term_max_tokens=500</code> is a nominal limit; in practice character truncation is the fallback: input is capped at <code>500*4=2000</code> characters and output at <code>500*2=1000</code> characters, with the excess truncated silently.</p>

<div class="mermaid">flowchart TB
    subgraph Trigger["Writing and summarization (each add)"]
        NEW[New stage content] --&gt; CUR[Read existing summary&lt;br/&gt;get_summary]
        CUR --&gt; LLM[LLM fuses and generates a new summary]
        LLM --&gt; CAP{Summary too long?&lt;br/&gt;above max_token_limit × 2}
        CAP --&gt;|Yes| TRUNC[Truncate to 1000 characters]
        CAP --&gt;|No| KEEP[Keep as is]
    end
    subgraph Persist["Persistence (single file)"]
        TRUNC --&gt; FILE[(medium_summary.json&lt;br/&gt;summary + stage_summaries + key_values)]
        KEEP --&gt; FILE
    end</div>

<p>0.4.8 fixed the previous mismatch between read and write file names: persistence and loading both use <code>medium_summary.json</code>, and the written content includes the overall summary, stage summaries, the KV sidecar and the update time. After a process restart, <code>_load_from_file()</code> restores the stage summaries and KV; while the session history is still empty, <code>get_summary()</code> falls back to the <code>_restored_summary</code> recovered from disk, so historical summaries are no longer lost.</p>
<p>The workflow also writes another kind of mid-term data: after each stage completes, <code>WorkflowMemory.after_stage_completion()</code> extracts statistics such as scene count, character count, issue count and repair parameters and generates a timestamped stage summary; numeric fields get avg / min / max / count, and <code>completeness_score</code> gets an improving / declining / stable trend verdict. At most 20 statistics summaries are retained on write.</p>
<p>Character-to-token conversion assumes "4 characters ≈ 1 token", which systematically underestimates the token count for Chinese. Compression still happens functionally, but the "500 tokens" semantics in the configuration are not precise for Chinese content.</p>
<h2>Long-term memory</h2>
<p>Long-term memory uses Chroma with the collection <code>script_{script_id}_memory</code> and the persistence directory <code>data/memory/{script_id}/</code>. On write, <code>tags</code> / <code>category</code> are concatenated into the body before indexing so that metadata participates in semantic recall; retrieval uses <code>similarity_search_with_score</code> to take the top <code>k=3</code> entries.</p>
<p>The vector store is initialized asynchronously in a background thread pool; if a business request arrives first, <code>_ensure_vectorstore()</code> waits for initialization to finish, avoiding blocking during construction. In addition to vector retrieval, the long-term layer maintains the <code>long_term_kv.json</code> sidecar: writes store KV by key first and then write to the vector store, so a vector store failure does not affect exact key hits.</p>

<div class="mermaid">flowchart TB
    subgraph Storage[Storage]
        T[Memory entry + tags/category] --&gt; E[Shared embedding model]
        E --&gt; V[(Chroma vector store&lt;br/&gt;one collection per script)]
        T --&gt; KV[(long_term_kv.json&lt;br/&gt;exact access by key)]
    end
    subgraph Retrieval[Retrieval]
        Q[Query: 林小雨的服装] --&gt; E2[Embedding model]
        E2 --&gt; S[similarity_search_with_score&lt;br/&gt;k=3]
        V --&gt; S
        S --&gt; R[Distance converted to relevance&lt;br/&gt;1 - distance/2 ≥ 0.7]
        Q --&gt; EXACT[Exact KV hit&lt;br/&gt;score=1.0]
    end</div>

<p>The relevance conversion has been fixed: Chroma's default L2 metric returns a distance, and <code>_relevance_from_distance()</code> uses <code>1 - distance/2</code> to convert the squared Euclidean distance of unit-normalized vectors into cosine similarity, then filters by <code>relevance &gt;= long_term_score_threshold</code> (0.7 by default); the direction is consistent with "keep the more similar results".</p>
<p>A vector store that only grows and never deletes would keep expanding, so <code>prune_old()</code> is called after each write: <code>long_term_max_documents</code> (500 by default) is the retention cap, and when exceeded, the oldest records are deleted by the <code>timestamp</code> metadata. <code>clear()</code> deletes and rebuilds the entire collection.</p>
<p>The long-term layer is a cold-start system driven by successful samples. After a workflow stage completes, <code>_is_successful_case</code> first decides whether it qualifies (for example, <code>parse_script</code> requires <code>completeness_score &gt;= 0.8</code>), and only then generates an entry: the format is stage name + statistics + scene/character/shot summary, a single entry is limited to 2000 characters, and the 30 most recent successful patterns are retained. If it does not qualify, the write is skipped.</p>
<p>An empty vector store is therefore not an anomaly: when the collection has zero documents, semantic retrieval quietly returns zero results, but the existing KV sidecar can still be hit by key; logic that relies solely on historical experience for enhancement silently degrades to "no experience available".</p>
<p>There is another class of long-term entries written by the template manager: prompts that passed the quality audit are serialized and saved under the key <code>successful_prompt_patterns</code>, deduplicated by hash, with the 200 most recent retained. They only serve the prompt conversion node as a historical reference, and <code>history_hint</code> takes the first 100 characters of the first entry; these entries are not fed back into the template vector index, and template recall still follows the template library.</p>
<p>Two constraints must be verified: queries and writes must use the same embedding model and dimensions, because changing the model is changing the yardstick; when <code>MemoryConfig.embeddings</code> is not provided explicitly, the shared embedding factory is reused, avoiding initialization of a second, unrelated model.</p>
<h2>Write dispatch</h2>
<p><code>ScriptMemory.add(input_text, output_text, level, metadata)</code> means one interaction, not a key-value write. All entries are written to short-term memory first, then routed by level or importance:</p>
<ul>
<li><code>level=MEDIUM_TERM</code>: also write into the mid-term summary chain.</li>
<li><code>level=LONG_TERM</code> with the long-term layer available: write KV by key first, then write "question + answer" into Chroma.</li>
<li>No level specified: when <code>metadata.important</code> is true, promote to mid-term; when short-term usage reaches 80% of capacity, take the 5 most recent entries, condense them into a summary and write it to mid-term.</li>
</ul>

<div class="mermaid">flowchart TB
    subgraph Write[Write path]
        I[add input/output] --&gt; ST[Short-term memory&lt;br/&gt;deque + Redis + KV]
        ST --&gt;|metadata.important| MT[Mid-term memory&lt;br/&gt;LLM summary fusion]
        ST --&gt;|window usage ≥ 80%&lt;br/&gt;5 most recent entries condensed| MT
        I --&gt;|level=LONG_TERM| KV[Long-term KV write by key]
        KV --&gt; LT[Long-term memory&lt;br/&gt;Chroma vectors]
    end
    subgraph Read[Recall path]
        Q[recall query, level, k] --&gt; R1[Short-term get_recent]
        Q --&gt; R2[Mid-term key hit or summary]
        Q --&gt; R3[Long-term key hit + semantic retrieval]
        R1 &amp; R2 &amp; R3 --&gt; MC[MemoryContext assembled by layer]
    end</div>

<p><code>add_stage()</code> takes another path: stage content is written to mid-term; when <code>metadata.important</code> is true and the long-term layer is available, it likewise writes the long-term KV first and then the vector store. There is no automatic "mid-term → long-term" promotion; entering long-term memory requires the caller to pass <code>level=LONG_TERM</code> explicitly or to mark it through <code>add_stage</code>.</p>
<p>The 80% watermark check has no "already compressed" marker: once the window reaches 16 entries, every <code>add()</code> triggers another summary LLM call, and near full capacity the 5 most recent entries fetched each time overlap heavily. This is extra call overhead in the current implementation.</p>
<h2>Recall assembly</h2>
<p><code>recall(query, level=None, k=3)</code> returns a <code>MemoryContext</code>, and all three layers first try an exact key hit before falling back to semantic or window results:</p>
<ul>
<li>Short-term: take the most recent <code>k</code> entries first; when <code>query</code> hits the content, output or metadata key, the matching entry is returned first.</li>
<li>Mid-term: when <code>has_value(query)</code> is true, return the original text of that key; otherwise return the overall summary.</li>
<li>Long-term: KV hits are placed first with <code>score=1.0</code>, then vector retrieval results are added and deduplicated, and the first <code>k</code> entries are taken overall.</li>
</ul>

<div class="mermaid">sequenceDiagram
    participant A as Agent
    participant M as MemoryManager
    participant S as ScriptMemory
    participant C as MemoryContext
    A-&gt;&gt;M: recall(query, level, k, script_id)
    M-&gt;&gt;S: route by script_id
    S-&gt;&gt;S: short-term get_recent / mid-term key+summary / long-term key+search
    S-&gt;&gt;C: assemble the three layer fields
    C--&gt;&gt;A: to_prompt(max_tokens=2000)
    Note over C: no weighted fusion, concatenated by layer</div>

<p><code>to_prompt(max_tokens=2000)</code> concatenates "recent dialogue / historical summary / related experience" in order. Short-term takes at most 10 entries, truncating any entry over 500 characters; long-term takes at most 5 entries, truncating any entry over 800 characters. The overall estimate assumes 1 token ≈ 2 characters; when the budget is exceeded it falls back to the most recent period or newline and appends <code>[上下文已截断]</code>.</p>
<p>There is no weighted fusion of 0.6 / 0.3 / 0.1 here, and no <code>MemoryFusion</code> class. Trade-offs across the three layers happen in only two places: the formatting limits of <code>to_prompt()</code> and the <code>level</code> passed by the caller. <code>MemoryManager.get()</code> does not go through <code>recall()</code>; it reads the KV of the corresponding layer directly by <code>level</code>: a hit returns the deserialized value, a miss returns the default; <code>get_list</code> / <code>count</code> / <code>exists</code> work the same way.</p>
<h2>Degradation and limits</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Scenario</th>
<th style="text-align:left">Behavior</th>
<th style="text-align:left">Impact</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Redis initialization fails</td>
<td style="text-align:left">Switch to memory after a warning; if a path is configured, write <code>short_term.json</code> and the KV sidecar</td>
<td style="text-align:left">Cross-process visibility is lost; a restart can recover from the files</td>
</tr>
<tr>
<td style="text-align:left">Redis fails at runtime</td>
<td style="text-align:left">The message window and session history for that interaction are not persisted, while KV is still visible in-process</td>
<td style="text-align:left">The recent list is missing during the outage, and there is no automatic reconnect</td>
</tr>
<tr>
<td style="text-align:left">Chroma not enabled or unavailable</td>
<td style="text-align:left"><code>long_term</code> is <code>None</code>, and writes and recall skip vector capabilities</td>
<td style="text-align:left">Long-term semantic retrieval is missing; short-term and mid-term keep working, with no substitute vector store</td>
</tr>
<tr>
<td style="text-align:left">Long-term vector store is empty</td>
<td style="text-align:left">Semantic retrieval returns zero results without raising errors</td>
<td style="text-align:left">Experience enhancement silently stops working, but exact KV hits still work; document count needs monitoring</td>
</tr>
<tr>
<td style="text-align:left">Embedding model or dimensions inconsistent</td>
<td style="text-align:left">Similarity scores become meaningless</td>
<td style="text-align:left">Recall results are unusable, and no error is raised</td>
</tr>
<tr>
<td style="text-align:left">Continuous vector store writes</td>
<td style="text-align:left">After each write, the oldest records are pruned per <code>long_term_max_documents</code></td>
<td style="text-align:left">500 entries are kept by default; adjustable through configuration or disabled (&lt;=0)</td>
</tr>
</tbody>
</table>
<ul>
<li><code>EPHEMERAL</code> exists only in the enum and has no implementation.</li>
<li>There is no automatic promotion from mid-term to long-term, and no importance-scoring tiers.</li>
<li>There is no weighted fusion or cross-layer reranking; <code>MemoryContext</code> only concatenates and truncates by layer.</li>
<li>With <code>long_term_enabled=False</code> existing data is still probed; if historical entries are found the layer is enabled automatically and the configuration is written back, so a configuration mistake does not silently invalidate old memories.</li>
<li>Memory is isolated by <code>script_id</code>; cross-script migration and sharing are not part of the current capabilities.</li>
</ul>
<p>For checkpoints and task recovery see <a href="/docs/core-design/checkpoint">Checkpoints and Recovery</a>; for knowledge base indexing and template retrieval see <a href="/docs/knowledge/rag-knowledge-base">Knowledge Base and Retrieval</a>.</p>
