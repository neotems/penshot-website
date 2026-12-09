---
title: "Knowledge Base and Retrieval"
sidebar_label: "Knowledge Base and Retrieval"
description: "The indexing, chunking, vector retrieval and template recall implementation of the PenShot RAG knowledge base, including LongScriptChunker, read-only cross-script reuse, the migration script and the current wiring status."
keywords: ["RAG","knowledge base","vector retrieval","template recall","LongScriptChunker","Chroma","Embedding","reranking","chunking","cross-script reuse"]
---

<p>PenShot's knowledge base and retrieval layer is split into two independent chains: prompt templates are recalled by character/scene anchors, with a default threshold of 0.80, 2 results per call and at most 6 injected, and when the local script's quota is not filled they are topped up read-only from other scripts; script content indexing is still handled by <code>ScriptKnowledgeBase</code>, which uses manual cosine similarity to serve continuity checks. The three-layer memory is a third chain that only meets the other two at workflow nodes.</p>

<h2>Capabilities and wiring status</h2>
<p>The template chain sits under the prompt template manager <code>PromptTemplateManager</code> (<code>prompts/prompt_template_manager.py</code>), and workflow nodes never access the vector store directly. The table below shows where each capability lives and its actual status as of v0.4.9.</p>
<table>
<thead>
<tr>
<th>Capability</th>
<th>Implementation</th>
<th>Status</th>
</tr>
</thead>
<tbody>
<tr>
<td>Template accumulation and anchor recall</td>
<td><code>search_similar_detailed</code>, <code>_recall_patterns_by_anchors</code></td>
<td>Wired</td>
</tr>
<tr>
<td>Read-only cross-script recall</td>
<td><code>_retrieve_global</code>, <code>include_global=true</code></td>
<td>Wired, enabled by default</td>
</tr>
<tr>
<td>legacy template isolation</td>
<td><code>is_legacy_template</code> and the migration script</td>
<td>Wired, migration must be run manually</td>
</tr>
<tr>
<td>Recall diagnostics</td>
<td><code>metadata.anchor_recall</code></td>
<td>Wired</td>
</tr>
<tr>
<td>Script content indexing and retrieval</td>
<td><code>ScriptKnowledgeBase</code>, manual cosine</td>
<td>Wired</td>
</tr>
<tr>
<td>Similar-scene retrieval for continuity</td>
<td><code>search_similar_scene</code>, <code>top_k=2</code></td>
<td>Wired</td>
</tr>
<tr>
<td>Long-script chunking</td>
<td><code>LongScriptChunker</code></td>
<td>Implemented, not wired</td>
</tr>
<tr>
<td>Cross-encoder reranking</td>
<td><code>create_retriever_for_script</code></td>
<td>Assembled, disabled by default, no production caller</td>
</tr>
<tr>
<td>Knowledge router and hybrid retrieval</td>
<td><code>KnowledgeRouter</code></td>
<td>Implemented, not wired</td>
</tr>
<tr>
<td>GraphRAG graph retrieval</td>
<td>No corresponding code</td>
<td>Not implemented</td>
</tr>
</tbody>
</table>

<h2>Knowledge base architecture</h2>
<p>The indexing layer consists of two mutually independent LlamaIndex vector indices, both using <code>SimpleVectorStore</code> as the storage backend and <code>script_id</code> as the isolation key. The template index stores successful prompts that pass the ingestion policy, organized into per-script directories; cross-script recall does not build a merged index but scans the caches of other scripts and loads their persisted indices read-only. The script content index is provided by the embedded <code>ScriptKnowledgeBase</code> (<code>knowledge/llamaIndex/llama_index_knowledge.py</code>), which stores scene and character documents. The two differ in scoring and filtering rules and must not be treated as the same retrieval entry point.</p>
<p><code>ScriptKnowledgeBase</code> is constructed as <code>(embeddings, script_id, storage_dir=None, chunk_size=512, chunk_overlap=20)</code>, where the second parameter is required; internally it uses four dictionaries—<code>_indices</code>, <code>_vector_stores</code>, <code>_storage_contexts</code> and <code>_retrievers</code>—to isolate data by script ID. The template manager maintains indices and caches per <code>script_id</code>, and cross-script sources are stored separately in <code>_global_sources</code>, apart from local indices, ensuring they are never written back or included in rebuilds.</p>

<div class="mermaid">flowchart TB
    subgraph Workflow[Workflow node layer]
        W1[Script parsing]
        W2[Prompt conversion]
        W3[Quality audit]
        W4[Continuity guardian]
    end
    subgraph Hub[Knowledge hub]
        H1[PromptTemplateManager]
    end
    subgraph Store[Indices and memory]
        S1[Local script template index]
        S2[Read-only cross-script recall]
        S3[ScriptKnowledgeBase script index]
        S4[Three-layer memory]
    end
    subgraph Disk[Persistence]
        P1[(templates_cache.json and index_store)]
        P2[(default__vector_store.json docstore.json index_store.json)]
        P3[(Chroma)]
    end
    subgraph Idle[Implemented but not wired]
        K1[KnowledgeRouter]
    end
    W1 --&gt;|add_parsed_script| H1
    W2 --&gt;|search_similar_detailed| H1
    W3 --&gt;|decide_ingestion and save_successful_prompt| H1
    W4 --&gt;|search_similar_scene| H1
    H1 --&gt; S1
    S1 -.-&gt;|quota not full and include_global| S2
    H1 --&gt; S3
    H1 -.-&gt; S4
    S1 --&gt; P1
    S3 --&gt; P2
    S4 --&gt; P3
    K1 -.-&gt;|dangling reference| S3
    K1 -.-&gt;|dangling reference| S4</div>

<p>Template ingestion also writes successful patterns into the long-term memory key <code>successful_prompt_patterns</code> (the 200 most recent are retained). The workflow conversion node reads this batch of memories and merges it with recall results, but the memory content is never fed back into the vector index. For how the three-layer memory writes and recalls, see <a href="/docs/knowledge/memory">Memory System</a>.</p>

<h2>Indexing and chunking</h2>
<p>"Chunking" has two unrelated meanings in the code: text splitting at ingestion time, and long-script chunking that is not yet wired. The former determines retrieval granularity, the latter determines how many scenes a single task processes.</p>

<h3>Template ingestion</h3>
<p><code>save_successful_prompt(fragment_id, prompt_text, quality_score, script_id, additional_metadata, source, audit_status)</code> requires the caller to pass <code>source</code> and <code>audit_status</code> explicitly; the method no longer infers the source itself. The write goes through <code>add_template</code>: templates longer than 2000 characters are truncated to 1997 characters plus an ellipsis, deduplication is done both by hash and by full text, and <code>_processing_stack</code> prevents recursive re-entry.</p>
<p>Metadata is first cleaned by <code>MetadataPolicy.sanitize</code>, and only whitelisted fields are allowed into the vector store: <code>type</code>, <code>hash</code>, <code>script_id</code>, <code>timestamp</code>, <code>quality_score</code>, <code>fragment_id</code>, <code>scene</code>, <code>style</code>, <code>shot_type</code>, <code>duration</code>, <code>task_id</code>, <code>source</code>, <code>schema_version</code>, <code>audit_status</code>; a single field longer than 256 characters is truncated, and the raw prompt only goes into <code>Document.text</code>. When <code>schema_version</code> is missing the current contract version <code>0.4.4</code> is written, and when <code>audit_status</code> is missing <code>unknown</code> is written. Templates are split into nodes by <code>SentenceSplitter</code> at 1024/20, so a template close to 2000 characters occupies multiple nodes, and retrieval quotas count nodes rather than templates.</p>

<h3>Script content ingestion</h3>
<p>When <code>add_parsed_script(parsed_script, script_id)</code> is called, the script is first converted into two kinds of documents: one <code>type=scene</code> document per scene, with metadata containing <code>scene_id</code>, <code>location</code>, <code>time_of_day</code> and <code>element_count</code>; and one <code>type=character</code> document per character, with metadata containing <code>character_name</code>, <code>gender</code> and <code>role</code>. The total number of documents equals the number of scenes plus characters, and <code>script_id</code> is injected into each document by the ingestion method; if <code>script_id</code> is not passed, one is generated from a timestamp.</p>
<p>The choice of node parser is a conditional branch: when <code>chunk_size &gt; 1000</code>, <code>SentenceWindowNodeParser</code> is used (window 3), otherwise <code>SentenceSplitter</code>. The default is 512/20, so the default path is <code>SentenceSplitter</code>; increasing the chunking parameters also switches the parser. The split nodes are vectorized by the embedding model and written into <code>SimpleVectorStore</code>, then persisted immediately by <code>_save_storage</code>, which also verifies that the vector file and docstore were written successfully.</p>

<div class="mermaid">flowchart TD
    A[ParsedScript scenes and characters] --&gt; B[create_documents]
    B --&gt; C{chunk_size &gt; 1000}
    C --&gt;|Yes| D[SentenceWindowNodeParser window_size=3]
    C --&gt;|No| E[SentenceSplitter 512/20]
    D --&gt; F[Embedding model vectorization]
    E --&gt; F
    F --&gt; G[SimpleVectorStore isolated by script_id]
    G --&gt; H[_save_storage]
    H --&gt; I[default__vector_store.json docstore.json index_store.json]</div>


<h3>Long-script chunking: LongScriptChunker</h3>
<p><code>LongScriptChunker</code> (<code>continuity_guardian/long_script_chunker.py</code>) cuts the parsed scene sequence into chunks for block-by-block execution. The parameters are a maximum of 30 scenes per chunk, an estimated duration cap of 180 seconds per chunk, and an overlap of 3 scenes between chunks.</p>
<p>Splitting uses "or" conditions: a chunk is closed as soon as any condition is met. The check happens before a scene enters the chunk, so scenes are never cut in half, and a single over-long scene becomes the starting point of a new chunk. After closing a chunk, the last 3 scenes of the previous chunk are kept as the beginning of the new chunk, and the duration budget is recalculated. Scene duration is estimated as <code>max(10.0, 元素数 × 4.0)</code>: no model call is made, there is a 10-second floor, and the precision is limited.</p>
<p>The only implemented strategy is "split by scene"; the code contains no character arcs, emotion curves or balanced chunking. There is no production caller anywhere in the repository, and the three <code>ScriptChunk</code> fields <code>entry_character_states</code>, <code>exit_character_states</code> and <code>continuity_anchors</code> are only declared in the data class and never assigned when building chunks, so cross-chunk state passing has not landed yet. The currently available approach for very long scripts is to feed them in narrative segments and invoke the workflow segment by segment.</p>

<div class="mermaid">flowchart TD
    A[Iterate the scene sequence] --&gt; B{30 scenes reached or duration about to exceed 180 s}
    B --&gt;|No| C[Add scene to chunk and accumulate estimated duration]
    B --&gt;|Yes| D[Close the current chunk]
    D --&gt; E[Keep the last 3 scenes]
    E --&gt; C
    C --&gt; F[Iteration ends, close the final chunk]</div>


<h2>Retrieval</h2>
<p>There are two production retrieval paths with different rules, serving template recall and scene retrieval respectively.</p>

<h3>Template recall: local first, cross-script top-up</h3>
<p><code>search_similar_detailed(query_text, script_id, top_k, min_score, include_global)</code> first queries the local script index, then filters by four rules: discard scores below the threshold (which uses <code>&gt;=</code>), discard nodes whose <code>metadata.type</code> is not <code>prompt_template</code>, discard nodes marked as legacy, and also discard nodes matching the current script's legacy hash set. Results are truncated to <code>top_k</code>.</p>
<p>Only when the local hit count is below <code>top_k</code>, <code>include_global=true</code> and the embedding model is available, are other scripts scanned to fill the remaining quota. Cross-script sources read <code>templates_cache.json</code> by directory, and scripts whose entire library is legacy are skipped outright; persisted indices are loaded read-only, results are sorted by score, and the remaining quota is taken. Filtering rules match the local ones, results are appended after local hits, and they carry <code>source_scope=global</code> and <code>source_script_id</code>. Cross-script sources are never written into the current script's cache or index.</p>
<p>Production defaults come from <code>settings.prompt_templates</code>, injected by <code>WorkflowNodes</code> when constructing the manager: threshold <code>0.80</code>, <code>top_k=2</code>, <code>include_global=true</code>, <code>max_injected_patterns=6</code>. When <code>PromptTemplateManager</code> is constructed directly the class defaults are still <code>0.5</code> and <code>3</code>, so the two paths have different defaults and the configuration should be treated as authoritative.</p>
<table>
<thead>
<tr>
<th>Setting</th>
<th>Default</th>
<th>Description</th>
</tr>
</thead>
<tbody>
<tr>
<td><code>PENSHOT_PROMPT_TEMPLATES__MIN_SIMILARITY_SCORE</code></td>
<td><code>0.80</code></td>
<td>Filter threshold, calibrated against the 0.4.4 measured baseline</td>
</tr>
<tr>
<td><code>PENSHOT_PROMPT_TEMPLATES__TOP_K</code></td>
<td><code>2</code></td>
<td>Number of entries returned per query, filled locally first</td>
</tr>
<tr>
<td><code>PENSHOT_PROMPT_TEMPLATES__INCLUDE_GLOBAL</code></td>
<td><code>true</code></td>
<td>Read-only top-up from other scripts when the local quota is not filled</td>
</tr>
<tr>
<td><code>PENSHOT_PROMPT_TEMPLATES__MAX_INJECTED_PATTERNS</code></td>
<td><code>6</code></td>
<td>Upper bound on recalled entries handed to the converter after cross-fragment deduplication</td>
</tr>
</tbody>
</table>
<p>Diagnostics are returned with every retrieval and contain <code>status</code>, <code>attempted</code>, <code>retrieved</code>, <code>hits</code>, <code>local_hits</code>, <code>global_hits</code>, <code>min_score</code>, <code>max_score</code>, <code>threshold</code>, <code>kb</code> and <code>last_repair</code>. There are 11 status enumerations, so an empty list does not have to stand for "empty library", "index unavailable" and "score below threshold" at the same time.</p>
<table>
<thead>
<tr>
<th>Status</th>
<th>Meaning</th>
</tr>
</thead>
<tbody>
<tr>
<td><code>hit</code></td>
<td>Hits in the local script</td>
</tr>
<tr>
<td><code>hit_global</code></td>
<td>No local hit, but a cross-script top-up hit</td>
</tr>
<tr>
<td><code>first_run_no_history</code></td>
<td>Genuinely the first run: no historical templates and no cross-script hit</td>
</tr>
<tr>
<td><code>first_run_global_hit</code></td>
<td>The local script has no active templates, but a cross-script hit occurred</td>
</tr>
<tr>
<td><code>empty_templates</code></td>
<td>A history cache exists but there are 0 active templates (all legacy)</td>
</tr>
<tr>
<td><code>index_unavailable</code></td>
<td>Active templates exist but no usable index is available</td>
</tr>
<tr>
<td><code>index_load_failed</code></td>
<td>The index failed to load and no usable index remains</td>
</tr>
<tr>
<td><code>cache_index_mismatch</code></td>
<td>The cache and index document counts disagree, and this retrieval had no hits</td>
</tr>
<tr>
<td><code>embeddings_unavailable</code></td>
<td>The embedding model is unavailable</td>
</tr>
<tr>
<td><code>all_below_threshold</code></td>
<td>Nodes were retrieved but all are below the threshold</td>
</tr>
<tr>
<td><code>retrieval_error</code></td>
<td>The retrieval process raised an exception</td>
</tr>
</tbody>
</table>

<h3>Script content retrieval: manual cosine</h3>
<p><code>ScriptKnowledgeBase.query()</code> does not use a LlamaIndex retriever. It encodes the query with <code>embed_query_vector</code>, iterates over the vector store's <code>embedding_dict</code>, computes cosine similarity one by one, truncates to <code>top_k</code> in descending score order (5 by default), and then fetches text and metadata from the docstore. The complexity is O(N) with no approximate index; the cost is acceptable for a single script with dozens to hundreds of nodes, but beyond tens of thousands of documents query latency grows linearly with document count.</p>
<p>This path applies no score filtering at all, so low-scoring results can also fill the quota. The <code>search_type</code>, <code>use_rerank</code> and <code>rerank_model</code> parameters in the signature are never read; <code>search_similar_scene</code> passes <code>use_rerank=True</code> internally, which likewise produces no reranking behavior. The function returns early for missing parameters and missing indices: when <code>script_id</code> is not specified it returns an empty result with an <code>error</code> field, and when the index or vector store is not ready it also returns a structured error, never retrieving across scripts; when the vector norm is zero the similarity is treated as 0.</p>
<p>The two paths differ in scoring and filtering rules: the template path takes candidates first and then filters by threshold, type and legacy rules, while the content path is a threshold-free full cosine ranking, so scores from the two should not be compared directly.</p>

<div class="mermaid">flowchart LR
    subgraph Template[Template recall search_similar_detailed]
        T1[Query text] --&gt; T2[Local script as_retriever]
        T2 --&gt; T3[Threshold 0.80 and type filtering]
        T3 --&gt; T4[Exclude legacy and legacy hashes]
        T4 --&gt; T5{Quota not full and include_global}
        T5 --&gt;|Yes| T6[Read-only retrieval in other scripts, top up by score]
        T5 --&gt;|No| T7[Return local hits]
        T6 --&gt; T8[Local first, global after]
    end
    subgraph Content[Script content retrieval query]
        Q1[Query text] --&gt; Q2[embed_query]
        Q2 --&gt; Q3[Iterate embedding_dict and compute cosine]
        Q3 --&gt; Q4[Descending truncation top_k default 5]
        Q4 --&gt; Q5[No threshold filtering]
    end</div>


<h3>Empty results and index self-healing</h3>
<p>An empty retrieval is usually not a threshold problem but a problem with index recovery, migration state or the data itself. Read <code>anchor_recall.status</code> and the <code>kb</code> snapshot first, then troubleshoot with the table below.</p>
<table>
<thead>
<tr>
<th>Cause</th>
<th>Symptom</th>
<th>Handling</th>
</tr>
</thead>
<tbody>
<tr>
<td>The 0.4.4 migration was not run</td>
<td>0.4.3 defective templates have no legacy marker and still participate in recall</td>
<td>Dry-run first, then run <code>migrate_prompt_templates_044.py --apply</code></td>
</tr>
<tr>
<td>Incomplete index recovery</td>
<td><code>retrieve()</code> returns 0 entries; <code>from_vector_store</code> raises <code>Cannot initialize from a vector store that does not store text</code></td>
<td>Load with <code>StorageContext.from_defaults(persist_dir=...)</code>, then construct with <code>VectorStoreIndex(nodes=[], storage_context=...)</code></td>
</tr>
<tr>
<td>Cache and index inconsistent</td>
<td>Status is <code>cache_index_mismatch</code></td>
<td>A rebuild happens automatically before writing or retrieval; if the problem persists, check <code>index_store/</code></td>
</tr>
<tr>
<td>Missing docstore text</td>
<td>Vectors exist but no text can be fetched</td>
<td>Restore vectors, docstore and index together; do not load the vector file on its own</td>
</tr>
<tr>
<td><code>script_id</code> not passed</td>
<td>An empty result with <code>error</code>, or an empty list</td>
<td>The caller should check the return value and supply the script ID</td>
</tr>
<tr>
<td>Embedding model or dimensions inconsistent</td>
<td>No error, but scores are distorted</td>
<td>Rebuild the index after changing the model</td>
</tr>
<tr>
<td>No data in the library</td>
<td>Status is <code>empty_templates</code> or <code>first_run_no_history</code></td>
<td>Confirm the script has been ingested; long-term memory needs qualifying samples to accumulate first</td>
</tr>
<tr>
<td>Threshold too high</td>
<td>Status is <code>all_below_threshold</code></td>
<td>Use content retrieval to inspect raw scores, or lower <code>MIN_SIMILARITY_SCORE</code></td>
</tr>
</tbody>
</table>
<p>Before retrieval or writing, the template index is validated by <code>_ensure_index_ready</code>: if the index is missing or the document count does not match the number of active templates, it is fully rebuilt once from the cache; the same manager instance does not rebuild again, and the counts before and after the repair are written to <code>last_repair</code>. legacy entries do not participate in rebuilds.</p>
<p>When the vector file of the script content index is corrupted, <code>_recreate_vector_store</code> backs up the corrupted file as <code>*_corrupted_{时间戳}</code>, clears <code>docstore.json</code> and <code>index_store.json</code>, and rebuilds empty storage. The pre-corruption data is preserved in the backup file and must be re-ingested after recovery.</p>

<h2>Reranking</h2>
<p>There is only one place where reranking is implemented: <code>ScriptKnowledgeBase.create_retriever_for_script</code>. It supports two retrieval modes, <code>similarity</code> and <code>mmr</code> (<code>mmr_threshold=0.6</code>), and assembles <code>SentenceTransformerRerank</code> when the trigger condition holds: the model selection chain is local path, configured name, <code>BAAI/bge-reranker-large</code>; <code>top_n</code> takes the smaller of 3 and <code>similarity_top_k</code>; and it is attached to the retriever as a node post-processor. When reranking is enabled the retriever is rebuilt with <code>as_retriever</code> without the query mode, so mmr is overridden and the two cannot be combined.</p>
<p>The status is "assembled, not in effect": the trigger condition is <code>use_rerank or retriever_config.rerank_enabled</code>, while <code>rerank_enabled</code> defaults to <code>false</code>; the only caller, <code>KnowledgeRouter</code>, has no production caller itself; and the production path <code>query()</code> does not read <code>use_rerank</code>. Only when all three hold at once does reranking actually run.</p>
<table>
<thead>
<tr>
<th>Setting</th>
<th>Default</th>
<th>Description</th>
</tr>
</thead>
<tbody>
<tr>
<td><code>PENSHOT_RETRIEVER__RERANK_ENABLED</code></td>
<td><code>false</code></td>
<td>Master switch for reranking</td>
</tr>
<tr>
<td><code>PENSHOT_RETRIEVER__RERANK_MODEL_NAME</code></td>
<td><code>BAAI/bge-reranker-large</code></td>
<td>Fallback name used when the local path is unavailable</td>
</tr>
<tr>
<td><code>PENSHOT_RETRIEVER__RERANK_MODEL_LOCAL_PATH</code></td>
<td><code>data/models</code></td>
<td>Points to the parent directory by default; it should point to the directory containing the model files</td>
</tr>
<tr>
<td><code>PENSHOT_RETRIEVER__SEARCH_TYPE</code></td>
<td><code>similarity</code></td>
<td>Retrieval mode</td>
</tr>
<tr>
<td><code>PENSHOT_RETRIEVER__SIMILARITY_TOP_K</code></td>
<td><code>5</code></td>
<td>Number of initial candidates</td>
</tr>
</tbody>
</table>
<p>The default path <code>data/models</code> only passes an existence check, while the model files live in a subdirectory of it; if loading fails the exception is caught and degrades to no reranking. For reranking to actually take effect, all of the following must hold: the switch is on, the local path points to the model directory, and the call goes through the retriever assembly path rather than <code>query()</code>. A cross-encoder outputs relevance scores, which are on a different scale from cosine scores; after wiring it up, existing thresholds will need recalibration.</p>

<div class="mermaid">flowchart TB
    A[use_rerank or rerank_enabled] --&gt;|either is true| B[create_retriever_for_script]
    B --&gt; C[Model chain: local path, configured name, BAAI/bge-reranker-large]
    C --&gt; D[SentenceTransformerRerank top_n is the smaller of 3 and k]
    D --&gt; E[as_retriever attaches node_postprocessors]
    E --&gt; F[Reranked results]
    G["Default rerank_enabled=false"] -.-&gt;|not satisfied by default| A
    H[KnowledgeRouter not wired] -.-&gt;|only caller| B</div>


<h2>Ingestion policy and prompt conversion</h2>

<h3>Ingestion decision</h3>
<p>After the quality audit completes, the node calls <code>decide_ingestion(audit_status, quality_score, active_template_count, severities)</code> once for the whole batch of fragments and then applies the same verdict to every fragment. The decision order and outcomes are as follows.</p>
<table>
<thead>
<tr>
<th>Condition</th>
<th>Result</th>
<th>source</th>
</tr>
</thead>
<tbody>
<tr>
<td>No audit result</td>
<td>Reject, <code>pre_audit</code></td>
<td>Empty</td>
</tr>
<tr>
<td>Issues include <code>major</code> or <code>critical</code></td>
<td>Reject, <code>severe_violations</code></td>
<td>Empty</td>
</tr>
<tr>
<td>The local script has 0 active templates</td>
<td>Allow, <code>cold_start</code> (score threshold relaxed, severe defects not relaxed)</td>
<td><code>cold_start_seed</code></td>
</tr>
<tr>
<td>Audit status is <code>passed</code></td>
<td>Allow, <code>audit_passed</code></td>
<td><code>quality_audit_passed</code></td>
</tr>
<tr>
<td>Score ≥ 90</td>
<td>Allow, <code>score_threshold</code></td>
<td><code>quality_audit_score</code></td>
</tr>
<tr>
<td>Everything else</td>
<td>Reject, <code>below_threshold</code>; output is still produced and marked with <code>quality_gate</code></td>
<td>Empty</td>
</tr>
</tbody>
</table>
<p>The audit result's <code>metadata.quality_gate</code> records <code>status</code> (the decision reason), <code>score</code>, <code>blocking=false</code>, <code>ingestion_allowed</code> and <code>audit_status</code>. Failing the ingestion threshold is not the same as a task failure: the output is still produced, it just carries a "preview only" marker.</p>

<h3>Anchor recall and injection</h3>
<p>The prompt conversion node does not call <code>enhance_prompt</code> on the whole prompt; instead it builds an anchor query per fragment: the protagonist's name and contract appearance anchors plus the location and time of the scene it belongs to. Fragments without a contract or without character/scene anchors are counted in <code>queries_skipped</code> and no query is sent. Each query calls <code>search_similar_detailed</code> once (<code>top_k=2</code>); hits are deduplicated across fragments and truncated to <code>max_injected_patterns=6</code>, then the successful patterns from long-term memory are appended and handed to the converter through <code>apply_historical_context</code>.</p>
<p>Recall statistics are written to <code>instructions.metadata.anchor_recall</code>: <code>fragments</code>, <code>queries</code>, <code>queries_skipped</code>, <code>attempted</code>, <code>hits</code>, <code>injected</code>, <code>status</code>, <code>kb</code>, <code>min_score</code>, <code>max_score</code>, <code>top_k</code>, <code>error</code>, plus <code>rebuilt</code> when an index rebuild occurred. The status of multi-fragment queries is aggregated as "hits take priority, failures by severity".</p>
<p>Injection is capped in size, but rendering is still conservative: the <code>history_hint</code> of the LLM conversion path currently takes only the first 100 characters of the first recalled text as the "reference successful pattern". Therefore <code>anchor_recall.injected</code> records the number of entries handed to the converter, which is not the number of full entries the model actually reads. <code>enhance_prompt</code> and <code>get_best_match</code> remain public manager methods (the latter is equivalent to retrieval with <code>top_k=1</code>), but the current production chain has no caller for them.</p>

<div class="mermaid">flowchart TD
    A[Fragment set and consistency contract] --&gt; B{Fragment has character or scene anchors?}
    B --&gt;|No| S[Counted in queries_skipped]
    B --&gt;|Yes| C[Build anchor query]
    C --&gt; D[search_similar_detailed top_k=2]
    D --&gt; E[Local hits, topped up across scripts if insufficient]
    E --&gt; F[Deduplicate across fragments]
    F --&gt; G[Truncate to 6 entries]
    G --&gt; H[Merge successful patterns from long-term memory]
    H --&gt; I[apply_historical_context]
    I --&gt; J[Write anchor_recall statistics]</div>


<h3>Workflow call sites</h3>
<p>All four call sites are in <code>workflow_nodes.py</code>: the script parsing node ingests (<code>add_parsed_script</code>), the prompt conversion node recalls by anchors (<code>search_similar_detailed</code>), the quality audit node accumulates per the ingestion policy (<code>save_successful_prompt</code>), and the continuity guardian node retrieves similar scenes for each issue (<code>search_similar_scene</code>, <code>top_k=2</code>). Scene retrieval is preceded by a check of <code>is_script_kb_available()</code> (which requires the script to have been ingested), hits are written to the issue object's <code>historical_solutions</code>, and the write is guarded by <code>hasattr</code>. The attribute name <code>self.knowledge_manager</code> has type <code>PromptTemplateManager</code>; that is a historical naming artifact.</p>
<p>For the full responsibilities of the nodes see <a href="/docs/core-design/nodes">Workflow Nodes</a>, and for how continuity issues are decided and fixed see <a href="/docs/core-design/consistency">Consistency Strategy</a>.</p>

<div class="mermaid">flowchart LR
    N1[Script parsing] --&gt; N2[Storyboard generation] --&gt; N3[Video segmentation] --&gt; N4[Prompt conversion] --&gt; N5[Quality audit] --&gt; N6[Continuity guardian] --&gt; N7[Result generation]
    N1 -.-&gt; I1[add_parsed_script]
    N4 -.-&gt; I2[search_similar_detailed anchor recall]
    N5 -.-&gt; I3[decide_ingestion and save_successful_prompt]
    N6 -.-&gt; I4[search_similar_scene top_k=2]
    I1 --&gt; H[PromptTemplateManager]
    I2 --&gt; H
    I3 --&gt; H
    I4 --&gt; H</div>


<h3>Data flow</h3>
<p>Stage execution follows "read history when starting, query the knowledge base while running, write archives when finishing": before starting, the four processing nodes read historical context from the three memory layers by fixed keys (short-term issues, mid-term statistics, long-term patterns), and after finishing <code>WorkflowMemory.after_stage_completion</code> writes back into the three layers; on the knowledge base side the lines are parsing result ingestion, anchor recall and template accumulation. For memory key names and layering rules see <a href="/docs/knowledge/memory">Memory System</a>, and for the overall workflow structure see <a href="/docs/core-design/architecture">Technical Architecture</a>.</p>

<div class="mermaid">flowchart LR
    P[Script parsing] --&gt;|add_parsed_script| V[(Script vector index)]
    P --&gt; PR[(parsed_results JSON)]
    V --&gt;|query manual cosine| C[Continuity guardian]
    T[(Template index)] --&gt;|search_similar_detailed| E[Prompt conversion]
    T2[(Template index of other scripts, read-only)] -.-&gt;|top up when quota not full| E
    A[Quality audit] --&gt;|ingestion policy passes, save_successful_prompt| T
    W[(Three-layer memory)] -.-&gt;|historical context| P
    W -.-&gt;|successful patterns| E
    P --&gt;|stage write| W
    A --&gt;|stage write| W
    E --&gt;|stage write| W</div>


<h2>Persistence and recovery</h2>
<p>The template library is stored in <code>templates_cache.json</code> and <code>index_store/</code> under <code>data/embedding/prompt_templates/{script_id}/</code>; the script content index is stored in <code>data/embedding/script_kb/{script_id}/</code> and contains <code>default__vector_store.json</code> (the old name <code>vector_store.json</code> is also read for compatibility), <code>docstore.json</code> and <code>index_store.json</code>, while parsing results are stored separately as <code>parsed_results/{script_id}.json</code> in the same directory. The <code>graph_store.json</code> and <code>image__vector_store.json</code> files in that directory are empty placeholders written by LlamaIndex persistence and carry no data.</p>
<p>Loading is layered: when <code>ScriptKnowledgeBase</code> is constructed it only scans the script directory and reads parsing result JSON files into memory, while the vector index is restored lazily on first access by <code>_ensure_script_index</code> from <code>persist_dir</code>; the template index and cache are loaded on first access to that script. Cross-script sources are also loaded lazily, and read-only. After a process restart the three kinds of files recover independently of each other; templates in long-term memory are never fed back into the template index.</p>

<div class="mermaid">flowchart TB
    subgraph Runtime[Runtime]
        R1[Local script template index]
        R2[Read-only cross-script index]
        R3[Script content index]
        R4[Parsing result structure]
    end
    subgraph Disk[Disk, isolated by script]
        D1[(prompt_templates/script_id/templates_cache.json and index_store)]
        D2[(script_kb/script_id/default__vector_store.json docstore.json index_store.json)]
        D3[(parsed_results/script_id.json)]
    end
    R1 --&gt;|_save_index_for_script| D1
    D1 --&gt;|loaded on first access| R1
    D2 --&gt;|restored on first access| R3
    D1 -.-&gt;|read-only scan of other scripts| R2
    R4 --&gt;|_load_all_scripts at construction| D3
    R3 --&gt;|_save_parsed_result| D3</div>


<h3>0.4.4 template migration</h3>
<p>The migration script <code>scripts/migrate_prompt_templates_044.py</code> does two things: it moves defective templates already ingested in 0.4.3 into a quarantine list, and it marks old templates without <code>schema_version</code> as legacy. It is a dry-run by default and only prints statistics; <code>--apply</code> writes changes, and <code>--script-id SID</code> limits the run to a single script.</p>

```bash
python scripts/migrate_prompt_templates_044.py                    # 全库 dry-run
python scripts/migrate_prompt_templates_044.py --script-id SID     # 单剧本 dry-run
python scripts/migrate_prompt_templates_044.py --apply             # 全库写入
```

<p>Before writing, <code>templates_cache.json</code> and <code>index_store/</code> are backed up to <code>backups/044_{时间戳}/{script_id}/</code>; quarantined templates are written in full into <code>quarantine_044.json</code> rather than deleted; templates that are not quarantined but lack a version are marked <code>schema_version=legacy</code> and <code>audit_status=unknown</code>, after which the index is rebuilt from the migration result, and when there are no active templates the index directory is emptied. A <code>migration_044_report.json</code> is generated afterwards. If the migration is not run, old templates have no legacy marker and still participate in recall.</p>

<h2>Current limitations</h2>
<table>
<thead>
<tr>
<th>Limitation</th>
<th>Impact</th>
</tr>
</thead>
<tbody>
<tr>
<td>Manual cosine full scan</td>
<td>No approximate index, so query latency grows linearly beyond tens of thousands of nodes</td>
</tr>
<tr>
<td>Inconsistent scales between the two paths</td>
<td>Templates have a 0.80 threshold plus type/legacy filtering while content retrieval has no threshold, so scores are not comparable</td>
</tr>
<tr>
<td>Conservative recall rendering</td>
<td>At most 6 entries are injected, but <code>history_hint</code> only shows the first 100 characters of the first entry</td>
</tr>
<tr>
<td>Per-fragment retrieval</td>
<td>Each fragment with anchors issues one query, so retrieval count grows linearly with fragment count</td>
</tr>
<tr>
<td>Reranking not in effect</td>
<td><code>use_rerank</code> is a dummy parameter, the configuration is off by default, and the assembly entry point has no production caller</td>
</tr>
<tr>
<td>Knowledge router not wired</td>
<td>Neither hybrid retrieval nor MMR participates in the production chain</td>
</tr>
<tr>
<td>Long-script chunking not wired</td>
<td>Very long scripts must be fed in segments, and chunk state fields are not populated</td>
</tr>
<tr>
<td>GraphRAG not implemented</td>
<td>No entity extraction, graph storage or graph traversal</td>
</tr>
<tr>
<td>Cross-script read-only</td>
<td>It can only fill the local script's unfilled quota; hits are not accumulated back into the current script's index</td>
</tr>
<tr>
<td>Old templates require migration</td>
<td>Without the 0.4.4 migration, defective templates still participate in recall as active entries</td>
</tr>
<tr>
<td>No consistency validation</td>
<td>Changes to the embedding model or dimensions raise no error, and scores are distorted</td>
</tr>
<tr>
<td>No proactive diagnostics alerts</td>
<td>Empty libraries and first runs can be distinguished, but this is only written to metadata and raises no alerts</td>
</tr>
</tbody>
</table>
<p>When you need to verify specific behavior, refer to the current version of the <a href="https://github.com/neopen/story-shot-agent">repository source</a>; interfaces, defaults and wiring status may change between versions. For installation and the first run see <a href="/docs/getting-started/quick-start">Quick Start</a>.</p>
