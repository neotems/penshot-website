---
title: "Core Implementation"
sidebar_label: "Core Implementation"
description: "Implementation essentials of PenShot: multi-vendor LLM clients, YAML prompt management, asset generation and model adaptation, retry and loop control, task pool and context window management."
keywords: ["core implementation","LLM client","prompt management","asset generation","model adaptation","retry mechanism","loop control","task pool","YAML"]
---

<p>PenShot's core implementation is made up of seven kinds of foundation pieces: pluggable LLM clients, versioned YAML prompts, asset plans and backfill, model capability routing, call retry and loop control, task pool scheduling, and context window constraints. Together they determine whether a script can run through reliably and produce usable storyboard prompts.</p>
<blockquote>
<p><strong>Fact boundary</strong>: this page corresponds to the v0.4.9 source. The three memory layers are covered in <a href="/docs/knowledge/memory">Memory System</a>; the consistency contract and repair loop are covered in <a href="/docs/core-design/consistency">Consistency Strategy</a>; node-level inputs and outputs are covered in <a href="/docs/core-design/nodes">Workflow Nodes</a>.</p>
</blockquote>
<h2>Module breakdown</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Module</th>
<th style="text-align:left">Main files</th>
<th style="text-align:left">Responsibility</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">LLM client</td>
<td style="text-align:left"><code>client/</code>, <code>client_factory.py</code></td>
<td style="text-align:left">Unified vendor interface, model construction, three-level degradation</td>
</tr>
<tr>
<td style="text-align:left">Prompts</td>
<td style="text-align:left"><code>prompts/</code>, <code>prompt_load_manager.py</code>, <code>prompt_template_manager.py</code></td>
<td style="text-align:left">Load YAML by version and language, caching and template recall</td>
</tr>
<tr>
<td style="text-align:left">Asset pipeline</td>
<td style="text-align:left"><code>agent/asset_generator/</code></td>
<td style="text-align:left">Asset plan, manifest backfill, character/prop/scene image generation</td>
</tr>
<tr>
<td style="text-align:left">Model routing</td>
<td style="text-align:left"><code>agent/model_adapter/</code>, <code>config/settings.yaml</code></td>
<td style="text-align:left">Capability registry, rule matching, first-frame construction, Gate 1 warnings</td>
</tr>
<tr>
<td style="text-align:left">Quality and contract</td>
<td style="text-align:left"><code>agent/quality_auditor/</code>, <code>consistency/</code></td>
<td style="text-align:left">11 rule checks, appearance anchors, repair parameters</td>
</tr>
<tr>
<td style="text-align:left">Loop control</td>
<td style="text-align:left"><code>workflow_decision.py</code>, <code>workflow_state_types.py</code></td>
<td style="text-align:left">Hard limits, soft limits, global ceiling and decision states</td>
</tr>
<tr>
<td style="text-align:left">Task pool</td>
<td style="text-align:left"><code>task/</code>, <code>task_processor.py</code></td>
<td style="text-align:left">Priority queue, concurrent execution, state persistence</td>
</tr>
<tr>
<td style="text-align:left">Context constraints</td>
<td style="text-align:left"><code>memory_context.py</code>, <code>shot_config.py</code></td>
<td style="text-align:left">Assembly truncation and prompt length audit</td>
</tr>
</tbody>
</table>
<h2>LLM clients</h2>
<p>All clients inherit from <code>BaseClient</code> and only implement <code>llm_model()</code> and <code>llm_embed()</code>. Upper-layer agents depend on LangChain's <code>BaseLanguageModel</code> / <code>Embeddings</code> abstractions and are unaware of vendor differences. Configuration has two levels: config files and environment variables supply defaults, while code parameters override them in real time.</p>
<table>
<thead>
<tr>
<th style="text-align:left">Vendor</th>
<th style="text-align:left">Default <code>base_url</code></th>
<th style="text-align:left">Key parameters</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">OpenAI</td>
<td style="text-align:left"><code>https://api.openai.com/v1</code></td>
<td style="text-align:left"><code>timeout=300</code> (settings.yaml), <code>max_retries=3</code>; embeddings default to <code>text-embedding-3-small</code>, 1536 dimensions</td>
</tr>
<tr>
<td style="text-align:left">Ollama</td>
<td style="text-align:left"><code>http://localhost:11434</code></td>
<td style="text-align:left"><code>num_predict=max_tokens*4</code>, <code>keep_alive=timeout*5</code>, <code>num_thread=8</code></td>
</tr>
<tr>
<td style="text-align:left">Qwen</td>
<td style="text-align:left"><code>https://dashscope.aliyuncs.com/compatible-mode/v1</code></td>
<td style="text-align:left"><code>ChatTongyi</code>, <code>streaming=False</code>, sampling parameters passed through <code>model_kwargs</code></td>
</tr>
</tbody>
</table>
<p>The vendor is detected by domain in <code>detect_ai_provider_by_url()</code>: <code>openai.com</code> → OpenAI, <code>aliyuncs.com</code> → Qwen, <code>deepseek.com</code> → DeepSeek, everything else falls back to Ollama. Adding a vendor only requires registering it in <code>CLIENT_REGISTRY</code>; node code does not need to change.</p>
<h3>Degradation chain</h3>
<p>In PenShot the LLM is an enhancement rather than a requirement. The factory tries three levels: "default config → fallback config → return <code>None</code>". After receiving <code>None</code>, the upper layer switches to the rule engine path — for example video splitting degrades to rule-based splitting — so a task never fails as a whole just because the AI service is unavailable.</p>

<div class="mermaid">flowchart TB
    A[get_default_llm] --&gt; B{Default config available?}
    B --&gt;|Yes| C[Build BaseClient]
    B --&gt;|No| D{Fallback config available?}
    D --&gt;|Yes| C
    D --&gt;|No| E[Return None]
    E --&gt; F[Upper layer switches to rule engine]
    C --&gt; G[detect_ai_provider_by_url]
    G --&gt; H[OpenAI / Ollama / Qwen / DeepSeek]</div>

<p>Degradation only writes an <code>error</code> log; it does not retry or abort. The cost is a lower quality ceiling on the rule path, and callers have to monitor degradation events themselves.</p>
<p>Configuration precedence is: explicit code parameters &gt; environment variables &gt; config file defaults. Model name, temperature, timeout and retry count can all be overridden per call; keys are read only from config or the environment. When switching vendors, at minimum verify how <code>max_tokens</code> is counted, the embedding dimensions and structured-output support, otherwise you end up with "the config did not change, but the behavior did".</p>
<h3>Known side effects</h3>
<ul>
<li>The OpenAI / Qwen clients write to <code>os.environ</code> (<code>OPENAI_API_KEY</code>, <code>DASHSCOPE_API_KEY</code>) at construction time; multiple instances in the same process overwrite each other.</li>
<li>"max tokens" is not consistent in meaning: Ollama's <code>num_predict</code> counts generated tokens, and the code multiplies by 4 for headroom; Qwen's <code>temperature</code> / <code>timeout</code> can only be passed through <code>model_kwargs</code>.</li>
<li><code>LLMBaseConfig.seed</code> is only passed down by the Ollama client; OpenAI / Qwen do not accept this parameter.</li>
</ul>
<h2>Prompt management</h2>
<p>Prompts are maintained as YAML under the directory layout <code>prompts/{version}/{language}/</code>, with one or more template keys per agent. Switching version or language means switching directories, which makes parallel debugging and canary releases easy.</p>
<h3>Template structure</h3>
<p>Each file records <code>version</code> and <code>changelog</code> at the top, and the body is split into <code>system</code> / <code>user</code> parts. Taking <code>shot_segmenter</code> (version 1.3) as an example, the user template contains the following placeholders:</p>
<table>
<thead>
<tr>
<th style="text-align:left">Placeholder</th>
<th style="text-align:left">Source</th>
<th style="text-align:left">Purpose</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>{location}</code>, <code>{time_of_day}</code>, <code>{weather}</code>, <code>{description}</code></td>
<td style="text-align:left">Current scene</td>
<td style="text-align:left">Constrain space, time and atmosphere</td>
</tr>
<tr>
<td style="text-align:left"><code>{elements_list}</code></td>
<td style="text-align:left">Scene element list</td>
<td style="text-align:left">Allocate shots element by element</td>
</tr>
<tr>
<td style="text-align:left"><code>{global_context}</code></td>
<td style="text-align:left">Whole-script context</td>
<td style="text-align:left">Cross-scene constraints such as character costumes and key props</td>
</tr>
<tr>
<td style="text-align:left"><code>{repair_hint}</code></td>
<td style="text-align:left">Quality audit</td>
<td style="text-align:left">Targeted repair suggestions for the previous round's issues</td>
</tr>
<tr>
<td style="text-align:left"><code>{history_hint}</code></td>
<td style="text-align:left">Memory system</td>
<td style="text-align:left">Hints about common historical issues and quality levels</td>
</tr>
</tbody>
</table>
<p>Templates are organized as "rule constraints + splitting rules + shot continuity + transitions + confidence + one-shot examples", and require returning valid JSON directly. Dialogue completeness is stressed repeatedly, because omitting lines directly breaks the narrative.</p>
<h3>Loading and matching</h3>
<p><code>PromptManager</code> (<code>prompt_load_manager.py</code>) handles loading and caching. On the first call to <code>get_all_prompts()</code> it walks every YAML file in the directory, and the <code>_all_prompts_loaded</code> flag guarantees the full load happens only once; the cache holds up to 1024 entries and keeps the newest ones once exceeded.</p>

<div class="mermaid">flowchart LR
    A[get_prompt name] --&gt; B{Cache hit?}
    B --&gt;|Yes| C[Return template]
    B --&gt;|No| D[get_all_prompts lazy load]
    D --&gt; E[Iterate YAML key names]
    E --&gt; F{Key name or name field matches?}
    F --&gt;|Yes| C
    F --&gt;|No| G[Try stripping the _prompt suffix]
    G --&gt; H{Still no match?}
    H --&gt;|Yes| I[Raise KeyError]
    H --&gt;|No| C</div>

<p>The matching order is "cache → key name → <code>name</code> field → strip the <code>_prompt</code> suffix". The docstring lists five strategies, but the path actually implemented is the one above. There is one other historical leftover: in <code>get_all_prompts()</code> the <code>elif isinstance(data, dict)</code> branch that handles the old format is unreachable, because the preceding <code>if</code> already captures every dict. Neither affects the main flow.</p>
<p>Templates are isolated by <code>version + language</code> directories, so upgrading prompts needs no code change and rolling back just means switching back to the old directory. The cache is per process, so multi-process deployments each keep their own copy; after a template file is updated, the process must be restarted or the manager rebuilt before the change takes effect.</p>
<h3>Template recall</h3>
<p>The conversion stage also recalls historical successful templates by <code>script_id</code>: the default similarity threshold is 0.80, <code>top_k=2</code>, and at most 6 entries are injected per call; when local hits are insufficient it can recall templates from other scripts in read-only mode (<code>include_global=true</code>), but never writes to their index. Legacy templates from older versions were marked <code>legacy</code> in 0.4.4 and excluded from recall; after upgrading, you can migrate existing data with <code>scripts/migrate_prompt_templates_044.py</code>, which runs as a dry run by default and only writes with <code>--apply</code>.</p>
<h2>Asset pipeline</h2>
<p>Asset generation promotes "characters, props and scenes" from prompt descriptions into explicit objects that can be backfilled. The default configuration is <code>image.default.enabled=false</code>, so the node only produces an <code>asset_plan</code> and calls no image-generation API.</p>

<div class="mermaid">flowchart LR
    A[Parsed output&lt;br/&gt;characters/props/scenes] --&gt; B[AssetSpec spec&lt;br/&gt;char_ / prop_ / scene_]
    B --&gt; C["AssetPlanDocument&lt;br/&gt;assets[] + style_anchor"]
    C --&gt; D{image.default.enabled?}
    D --&gt;|No| E[Plan only&lt;br/&gt;status=pending]
    D --&gt;|Yes| F[Call image generation provider&lt;br/&gt;produce asset_ref]
    F --&gt; G[AssetGenerationReport&lt;br/&gt;generated / failed / skipped]
    G --&gt; H[AssetManifest&lt;br/&gt;bindings + asset_id_map]
    H --&gt; I[Backfill prompts&lt;br/&gt;asset_ref replaces placeholder]</div>

<table>
<thead>
<tr><th>Object</th><th>Key fields</th><th>Purpose</th></tr>
</thead>
<tbody>
<tr><td><code>AssetSpec</code></td><td><code>asset_id</code>, <code>asset_type</code>, <code>views</code>, <code>status</code>, <code>asset_ref</code></td><td>Declare a single asset and its generation spec</td></tr>
<tr><td><code>AssetPlanDocument</code></td><td><code>schema_version</code>, <code>style_anchor</code>, <code>assets[]</code></td><td>Declarative plan handed to downstream</td></tr>
<tr><td><code>AssetManifest</code></td><td><code>bindings[]</code>, <code>asset_id_map</code></td><td>Real asset references backfilled by downstream</td></tr>
<tr><td><code>AssetGenerationReport</code></td><td><code>specs[]</code>, <code>stats</code></td><td>Per-asset status and statistics</td></tr>
</tbody>
</table>
<p>Character assets generate three views by default — <code>front</code>, <code>side</code> and <code>back</code>; the manifest looks up bindings by canonical <code>asset_id</code>, preferring the <code>asset_id_map</code> rename mapping. An asset generation failure does not block the main chain: the report records <code>failed</code>, the affected fragment keeps using its text description, and the quality review raises an asset-usage warning.</p>
<h2>Model routing</h2>
<p>The routing layer separates "writing prompts" from "choosing a model". The capability registry statically declares each video model's duration ceiling, image-to-video support, camera control and consistency scores; routing rules in <code>settings.yaml</code> match by priority and output a <code>RoutePlan</code> plus a per-fragment <code>AdaptedPromptPackage</code>.</p>
<table>
<thead>
<tr><th>Model</th><th>Max duration</th><th>Image-to-video</th><th>Camera control</th><th>Text rendering / consistency</th><th>Aesthetic bias</th></tr>
</thead>
<tbody>
<tr><td><code>runway_gen4</code></td><td>10.0s</td><td>Supported</td><td>Supported</td><td>0.5 / 0.8</td><td>Cinematic</td></tr>
<tr><td><code>kling_3</code></td><td>10.0s</td><td>Supported</td><td>Supported</td><td>0.7 / 0.9</td><td>Realistic</td></tr>
<tr><td><code>luma_dream</code></td><td>5.0s</td><td>Supported</td><td>Supported</td><td>0.6 / 0.7</td><td>Cinematic</td></tr>
<tr><td><code>sora_2</code></td><td>60.0s</td><td>Not supported</td><td>Not supported</td><td>0.95 / 0.85</td><td>Realistic</td></tr>
<tr><td><code>pika_2</code></td><td>4.0s</td><td>Supported</td><td>Supported</td><td>0.4 / 0.6</td><td>Anime</td></tr>
</tbody>
</table>
<p>There are five default rules, in descending priority: <code>critical_text</code> (the first frame must present readable text) → <code>high_consistency</code> (high character consistency requirement) → <code>complex_motion</code> (complex motion) → <code>anime_style</code> (anime style) → <code>cinematic_long_take</code> (cinematic look and duration ≥ 8 seconds). When no rule matches, <code>routing.default_model</code> is used, which defaults to <code>kling_3</code>.</p>
<p>Image-to-video is two-stage: <code>first_frame_builder</code> first generates a static first-frame prompt, which the video model then animates. A first-frame prompt must not mix in motion sequences, and Gate 1 checks for staticness; the <code>critical_text</code> route additionally requires the first frame to clearly present readable text. Gate 1 only writes back <code>warnings</code> and never blocks the output; <code>blocked_fragments</code> records fragments that still cannot satisfy capability constraints after routing, leaving them to downstream or human handling.</p>
<p>A routing failure does not roll back already-generated prompts: <code>route_plan</code> is set to empty, the main chain continues through review and output, and the issue is kept as a warning. The adaptation layer may override fields such as duration, style and camera, but must not rewrite asset identity, so that backfilled characters stay consistent with the plan.</p>
<h2>Call retry</h2>
<p>Agents call the model through <code>_call_llm_chat_with_retry()</code>: it assembles the system / user messages and hands them to <code>llm_chat_complete()</code>, which calls <code>llm.invoke()</code> and returns <code>response.content</code>. On exception it sleeps for 1 second (<code>sleep(1)</code>) and retries, with <code>max_retries=2</code> by default; if the last attempt also fails, the error is raised explicitly and left to the node layer and loop control.</p>

<div class="mermaid">sequenceDiagram
    participant A as Agent
    participant F as llm_chat_complete
    participant L as LLM
    A-&gt;&gt;F: system + user messages
    F-&gt;&gt;L: invoke
    L--&gt;&gt;F: response
    F--&gt;&gt;A: content string
    Note over A: Retry after sleep(1) on exception
    A-&gt;&gt;A: At most 2 attempts, then raise</div>

<p>The retry interval is hard-coded to 1 second and does not read the <code>retry_delay</code> configuration; it also does not distinguish retryable from non-retryable errors, so parameter-level 4xx errors are retried twice as well. This is a trade-off of latency for implementation simplicity.</p>
<h2>Loop control</h2>
<p>A multi-stage workflow easily spins on a single node. PenShot guards against this with three counters: the hard limit accumulates per node and never resets; the soft limit increments only on <code>NEEDS_RETRY</code> and resets to zero on success; the global counter is shared by all nodes and acts as the last line of defense.</p>

<div class="mermaid">graph TB
    subgraph "Retry control flow"
        A[Node start] --&gt; B{Hard limit check&lt;br/&gt;_check_and_increment_node_loop}
        B --&gt;|Exceeded| C[Return FAILED/NEEDS_HUMAN]
        B --&gt;|Passed| D[Execute node logic]
        D --&gt; E{Execution successful?}
        E --&gt;|Exception| F[Enter Error Handler]
        E --&gt;|Success| G[Call decision function]
        G --&gt; H{Decision result}
        H --&gt;|SUCCESS/VALID| I[Reset soft limit counter]
        I --&gt; J[Proceed to next node]
        H --&gt;|NEEDS_RETRY| K{Soft limit check&lt;br/&gt;_can_retry_stage}
        K --&gt;|Under limit| L[Retry count +1]
        L --&gt; A
        K --&gt;|Exceeded| M[Downgrade to NEEDS_REPAIR]
        M --&gt; N[Apply repair parameters]
        N --&gt; A
    end
    subgraph "Counter reference"
        O["Hard limit counter (node_current_loops)&lt;br/&gt;• +1 on every entry&lt;br/&gt;• Never resets&lt;br/&gt;• Prevents infinite loops"]
        P["Soft limit counter (stage_current_retries)&lt;br/&gt;• +1 only on NEEDS_RETRY&lt;br/&gt;• Resets on success&lt;br/&gt;• Controls quality retries"]
        Q["Global counter (global_current_loops)&lt;br/&gt;• +1 on every node entry&lt;br/&gt;• Shared by all nodes&lt;br/&gt;• Last line of defense"]
    end
    style B fill:#FF5722,color:white
    style K fill:#FF9800,color:black
    style H fill:#FFEB3B,color:black</div>

<table>
<thead>
<tr>
<th style="text-align:left">Mechanism</th>
<th style="text-align:left">Counter</th>
<th style="text-align:left">Default</th>
<th style="text-align:left">Reset condition</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Hard limit</td>
<td style="text-align:left"><code>node_current_loops</code></td>
<td style="text-align:left">Per-node configuration, 2 to 5</td>
<td style="text-align:left">Never resets</td>
</tr>
<tr>
<td style="text-align:left">Soft limit</td>
<td style="text-align:left"><code>stage_current_retries</code></td>
<td style="text-align:left">Mostly 3; assets, routing, audit and continuity use 2</td>
<td style="text-align:left">Reset to zero when the decision is <code>SUCCESS</code> / <code>VALID</code></td>
</tr>
<tr>
<td style="text-align:left">Global ceiling</td>
<td style="text-align:left"><code>global_current_loops</code></td>
<td style="text-align:left"><code>max_total_loops × 2</code>, default 40</td>
<td style="text-align:left">Never resets</td>
</tr>
</tbody>
</table>
<p>Source defaults for the per-node hard limits: <code>PARSE_SCRIPT=3</code>, <code>GENERATE_ASSETS=2</code>, <code>SEGMENT_SHOT=5</code>, <code>SPLIT_VIDEO=5</code>, <code>CONVERT_PROMPT=5</code>, <code>ROUTE_MODEL=5</code>, <code>AUDIT_QUALITY=3</code>, <code>CONTINUITY_CHECK=5</code>, <code>ERROR_HANDLER=5</code>, <code>HUMAN_INTERVENTION=2</code>. The global ceiling is computed at workflow startup as <code>config.max_total_loops × 2</code>; when no configuration is passed, <code>ShotConfig</code> defaults to 20, so the actual value is 40; the 30 in <code>WorkflowState</code> is only a separate fallback default. When the global counter reaches 80%, a single warning is emitted, guaranteed not to repeat by <code>loop_warning_issued</code>.</p>
<p>When the soft limit is exceeded the flow degrades to <code>NEEDS_REPAIR</code> instead of failing outright; repair parameters travel with the state and the node reruns with them. Only unrecoverable errors lead to <code>NEEDS_HUMAN</code> or <code>FAILED</code>.</p>
<p>Repair parameters are produced by the quality audit and continuity check, injected by <code>apply_repair_params()</code> before the node's next execution, and then rendered by the agent into <code>{repair_hint}</code>. The repair routing of the continuity check is wired up: depending on the problem source it can return to parsing, splitting, segmentation or conversion; repair rounds are bounded by the node limits, so it never loops forever.</p>

<div class="mermaid">stateDiagram-v2
    [*] --&gt; NodeExecution
    NodeExecution --&gt; Success: Business logic succeeded
    NodeExecution --&gt; NodeError: Exception thrown
    Success --&gt; DecisionFunction
    NodeError --&gt; ErrorHandling
    DecisionFunction --&gt; SUCCESS: No quality issues
    DecisionFunction --&gt; VALID: Minor issues, acceptable
    DecisionFunction --&gt; NEEDS_RETRY: Issues found, retry allowed
    DecisionFunction --&gt; NEEDS_REPAIR: Retry after repair
    DecisionFunction --&gt; NEEDS_ASSET_EDIT: Asset prompt needs editing
    DecisionFunction --&gt; NEEDS_HUMAN: Human intervention required
    DecisionFunction --&gt; FAILED: Severe failure
    NEEDS_RETRY --&gt; CheckSoftLimit
    CheckSoftLimit --&gt; NodeExecution: Under limit (current &lt; max)
    CheckSoftLimit --&gt; NEEDS_REPAIR: Limit exceeded
    NEEDS_REPAIR --&gt; NodeExecution: Retry after applying repair parameters
    SUCCESS --&gt; [*]: Reset soft limit, continue
    VALID --&gt; [*]: Reset soft limit, continue
    NEEDS_ASSET_EDIT --&gt; [*]: Rerun after manual asset prompt edit
    NEEDS_HUMAN --&gt; [*]: Waiting for human decision
    FAILED --&gt; [*]: Enter error handling
    ErrorHandling --&gt; NodeExecution: Recoverable error, start over
    ErrorHandling --&gt; NEEDS_HUMAN: Not recoverable
    ErrorHandling --&gt; [*]: Abort workflow</div>

<p>When diagnosing bottlenecks, look at the soft limit first, because the hard limit and global counter only trigger when things are out of control; the soft limit reflects how often quality retries happen.</p>
<h2>Task pool</h2>
<p>The access layers (REST, MCP, Python SDK) all enter the queue through <code>TaskFactory</code>; <code>AsyncTaskProcessor</code> schedules workers according to the concurrency level, and <code>TaskManager</code> handles state persistence.</p>

<div class="mermaid">flowchart TB
    subgraph Client[Client layer]
        A1[API request]
        A2[MCP call]
        A3[Python library]
    end
    subgraph TaskPool[Task pool layer]
        B1[TaskFactory&lt;br/&gt;task factory]
        B2[Ordered task queue&lt;br/&gt;priority-inserted list]
        B3[AsyncTaskProcessor&lt;br/&gt;async processor]
        B4[TaskManager&lt;br/&gt;state persistence]
    end
    subgraph Storage[Storage layer]
        C1[Redis&lt;br/&gt;task state]
        C2[In-memory cache&lt;br/&gt;workflow instances]
    end
    subgraph Executor[Executor layer]
        D1[Worker Pool&lt;br/&gt;worker threads]
        D2[MultiAgentPipeline&lt;br/&gt;agent pipeline]
    end
    A1 --&gt; B1
    A2 --&gt; B1
    A3 --&gt; B1
    B1 --&gt;|Create and register task| B4
    B1 --&gt;|Enqueue by priority| B2
    B2 --&gt;|Dequeue| B3
    B3 --&gt; D1
    D1 --&gt; D2
    B4 --&gt; C1
    B4 --&gt; C2</div>

<table>
<thead>
<tr>
<th style="text-align:left">Component</th>
<th style="text-align:left">Behavior</th>
<th style="text-align:left">Default</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>TaskFactory</code></td>
<td style="text-align:left">Sync / async submission, callbacks, batch submission</td>
<td style="text-align:left">—</td>
</tr>
<tr>
<td style="text-align:left">Ordered queue</td>
<td style="text-align:left">Four priority levels, ordered insertion, rejection when full</td>
<td style="text-align:left"><code>queue_size=1000</code></td>
</tr>
<tr>
<td style="text-align:left"><code>AsyncTaskProcessor</code></td>
<td style="text-align:left">Concurrency control, queue statistics, restart of tasks pending recovery</td>
<td style="text-align:left"><code>max_concurrent=10</code></td>
</tr>
<tr>
<td style="text-align:left"><code>TaskManager</code></td>
<td style="text-align:left">Redis / in-memory dual backend, TTL expiry</td>
<td style="text-align:left">Per configuration</td>
</tr>
</tbody>
</table>
<p>The priority enum is <code>LOW=1</code>, <code>NORMAL=2</code>, <code>HIGH=3</code>, <code>CRITICAL=4</code>. Enqueue uses <code>list.insert</code>, scanning from the head for the first task with a larger sort key and inserting before it, which is O(n) in the worst case. <code>heapq</code> is not used because traversal and removal by <code>task_id</code> (task cancellation) must be supported, and lazy deletion in a heap is harder to maintain; the 1000-entry queue ceiling is not a bottleneck either.</p>

<div class="mermaid">stateDiagram-v2
    [*] --&gt; PENDING: Task created
    PENDING --&gt; PROCESSING: Processing starts
    PROCESSING --&gt; SUCCESS: Processing succeeded
    PROCESSING --&gt; FAILED: Processing failed
    PROCESSING --&gt; CANCELLED: Cancelled by user
    PENDING --&gt; CANCELLED: Cancelled by user
    SUCCESS --&gt; [*]
    FAILED --&gt; [*]
    CANCELLED --&gt; [*]</div>

<p><code>recover_pending_tasks(max_age_hours=2)</code> re-enqueues tasks left unfinished within the last two hours after a process restart, for recovery from worker crashes or process failures. The boundary is: re-enqueued tasks always use <code>NORMAL</code> priority, so the original priority is lost, and tasks older than 2 hours are not recovered automatically.</p>
<p><code>get_stats()</code> returns queue status and active-task details in addition to cumulative counters; <code>cancel_task()</code> distinguishes cancelling a running task from removing a queued one. Task state is written to Redis or process memory, and cross-process queries depend on Redis being available.</p>

```python
from penshot.api import create_penshot_agent

agent = create_penshot_agent(
    max_concurrent=10,
    queue_size=1000
)

task_id = agent.breakdown_script_async(script_text)
status = agent.get_queue_status()
# {"queue_length", "queue_waiting", "active_tasks",
#  "max_concurrent", "queue_max_size", "queue_usage_percent"}
agent.cancel_task(task_id)
```

<h2>Quality checks</h2>
<p>The rule-based review runs 11 checks on the prompt packages; all are deterministic and never call an LLM.</p>
<table>
<thead>
<tr><th>Check</th><th>What is judged</th></tr>
</thead>
<tbody>
<tr><td>Fragment duration</td><td>A single fragment exceeds 5.5 seconds or is under 1.0 seconds</td></tr>
<tr><td>Prompt content</td><td>The prompt is empty</td></tr>
<tr><td>Prompt length</td><td>Exceeds <code>max_prompt_length</code> or falls below <code>min_prompt_length</code></td></tr>
<tr><td>Fragment count</td><td>There are no fragments at all</td></tr>
<tr><td>Model support</td><td>The model is neither in the capability registry nor in the base model enum</td></tr>
<tr><td>Appearance anchor contamination</td><td>A fragment prompt rewrites appearance anchors from the contract</td></tr>
<tr><td>Contract violation</td><td>Violates the constraints of the global consistency contract</td></tr>
<tr><td>Shot size consistency</td><td>The structured shot size disagrees with the prompt description</td></tr>
<tr><td>Camera movement consistency</td><td>The structured camera movement disagrees with the prompt description</td></tr>
<tr><td>Style / lighting conflict</td><td>Style and lighting descriptions contradict each other</td></tr>
<tr><td>Asset usage</td><td>An asset in the plan is not referenced by any fragment</td></tr>
</tbody>
</table>
<p>Status is decided by severity rules: any ERROR → <code>FAILED</code>, any CRITICAL → <code>CRITICAL_ISSUES</code>, two MAJOR or one MAJOR plus two MODERATE → <code>MAJOR_ISSUES</code>, any MODERATE → <code>MODERATE_ISSUES</code>, any WARNING or a check pass rate below 90% → <code>MINOR_ISSUES</code>, all clear → <code>PASSED</code>. The score is the check pass rate minus violation penalties (INFO 1%, WARNING 5%, MODERATE 15%, MAJOR 30%, CRITICAL 50%, ERROR 100%, capped by count with a floor of 0). When critical issues exist or major issues exceed 2, <code>needs_human_review</code> is set; repair parameters are written to <code>state.domain.repair_params</code> and consumed by the next conversion node. The continuity check provides six basic cross-checks and layers on contract anchors, cross-block transitions and style drift, routing repairs back to the source stage when problems appear; for the specific thresholds of review and guarding see <a href="/docs/core-design/consistency">Consistency Strategy</a>.</p>
<h2>Context window</h2>
<p>PenShot has no standalone <code>ContextWindowManager</code>, and performs no importance scoring or similarity deduplication. What is actually implemented is four deterministic rules:</p>
<table>
<thead>
<tr>
<th style="text-align:left">Rule</th>
<th style="text-align:left">Location</th>
<th style="text-align:left">Behavior</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Sliding window</td>
<td style="text-align:left"><code>ShortTermMemory</code></td>
<td style="text-align:left"><code>deque(maxlen=20)</code>, oldest entries dropped automatically</td>
</tr>
<tr>
<td style="text-align:left">Expiry reclamation</td>
<td style="text-align:left">Redis session history</td>
<td style="text-align:left"><code>ttl=3600</code> seconds; no automatic expiry in memory mode</td>
</tr>
<tr>
<td style="text-align:left">Assembly truncation</td>
<td style="text-align:left"><code>MemoryContext.to_prompt()</code></td>
<td style="text-align:left"><code>max_tokens=2000</code>, estimated at 1 token ≈ 2 characters</td>
</tr>
<tr>
<td style="text-align:left">Length audit</td>
<td style="text-align:left"><code>ShotConfig</code></td>
<td style="text-align:left"><code>max_prompt_length=200</code> words; exceeding it triggers <code>PROMPT_TOO_LONG</code></td>
</tr>
</tbody>
</table>

<div class="mermaid">flowchart TB
    subgraph ShortTermLayer[Short-term memory layer]
        C1[Full interaction] --&gt; W[deque maxlen=20&lt;br/&gt;sliding window]
        W --&gt; T[Redis TTL 3600s&lt;br/&gt;expiry reclamation]
    end
    subgraph PromptLayer[Prompt layer]
        W --&gt; P[MemoryContext.to_prompt&lt;br/&gt;layered assembly]
        P --&gt; TR[_truncate&lt;br/&gt;1 token ≈ 2 characters&lt;br/&gt;+ sentence-boundary fallback]
        TR --&gt; F[Final context&lt;br/&gt; ≤2000 tokens]
    end
    subgraph QualityLayer[Quality layer]
        G[Generated video prompt] --&gt; R{Length check&lt;br/&gt;200 words ± threshold}
        R --&gt;|Too long| FIX[PROMPT_TOO_LONG&lt;br/&gt;triggers repair loop]
        R --&gt;|Normal| PASS[Audit passed]
    end</div>

<p>Truncation uses character estimation rather than exact tokenization: all that is needed here is a safe upper bound that does not overflow the window, and introducing a tokenizer would add a dependency and computation to every assembly. The truncation point prefers to fall back to the nearest period or newline; if that would land beyond the last 30%, a hard cut is kept and a <code>[上下文已截断]</code> marker is appended.</p>
<p>Character estimation is conservative for Chinese: one Chinese character usually accounts for more than one token, whereas the implementation converts two characters into one token, so the effective Chinese capacity of 2000 tokens may be lower than expected. When precise billing or hard rate limiting is needed, replace it with a tokenizer.</p>
<p>Cross-scene consistency relies on the consistency contract and the <code>global_context</code> placeholder in prompts, rather than stuffing the entire script into every call. Long-script chunking happens at the scene and shot splitting stages: <code>shot_segmenter</code> processes scene by scene and <code>video_splitter</code> processes shot by shot, and each unit carries only its own scene information plus global constraints. Whole-script summary compression is future work; there is no implementation for it today.</p>
<h2>Implementation boundaries</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Boundary</th>
<th style="text-align:left">Current state</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">LLM degradation</td>
<td style="text-align:left">The three-level chain only writes logs; after degradation, output quality is guaranteed by rules</td>
</tr>
<tr>
<td style="text-align:left">Prompt cache</td>
<td style="text-align:left">Loaded in full once, 1024-entry ceiling; an unreachable branch exists</td>
</tr>
<tr>
<td style="text-align:left">Call retry</td>
<td style="text-align:left">Fixed 1-second interval, does not distinguish error types</td>
</tr>
<tr>
<td style="text-align:left">Loop limits</td>
<td style="text-align:left">Hard limit and global counter cannot be reset; the soft limit resets on success</td>
</tr>
<tr>
<td style="text-align:left">Task recovery</td>
<td style="text-align:left">Only tasks from the last two hours are recovered; priority degrades to <code>NORMAL</code></td>
</tr>
<tr>
<td style="text-align:left">Asset generation</td>
<td style="text-align:left">Disabled by default, plan only; failures do not block the main chain</td>
</tr>
<tr>
<td style="text-align:left">Model routing</td>
<td style="text-align:left">Static capability registry, rule matching, no online evaluation or fallback retraining</td>
</tr>
<tr>
<td style="text-align:left">Context management</td>
<td style="text-align:left">Window + truncation + length audit, no dynamic eviction</td>
</tr>
</tbody>
</table>
<p>For write dispatch, recall assembly and storage degradation in the memory layer see <a href="/docs/knowledge/memory">Memory System</a>; for the current write-only, never-read state of checkpoints see <a href="/docs/core-design/checkpoint">Checkpoints and Recovery</a>.</p>
