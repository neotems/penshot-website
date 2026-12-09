---
title: "Developer Guide"
sidebar_label: "Developer Guide"
description: "PenShot's local development environment, project structure, two-level state machine, startup paths, and the extension steps for adding agents, asset types and prompt templates."
keywords: ["developer guide","local development","project structure","state machine","extension point","new agent","asset types","prompt templates","PenShot source code"]
---

<p>For developers who need to modify PenShot's source code; it covers the local environment, project structure, the two-level state machine, workflow assembly, and how to extend agents, prompt templates and the asset/routing modules.</p>
<p>For first-time installation and running see <a href="/docs/getting-started/quick-start">Quick Start</a>; for SDK, REST and MCP usage see <a href="/docs/integrations/integration">Integration Guide</a>.</p>
<h2>Local development environment</h2>
<p>PenShot requires Python 3.10 or later and a working OpenAI-compatible LLM key. Redis is not a hard dependency for local development; it is only used to share task records in multi-process deployments.</p>

```bash
git clone https://github.com/neopen/story-shot-agent.git
cd story-shot-agent
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
cp .env.example .env
python -m pytest tests/ -x -q
```

<p>Dependencies are managed by <code>pyproject.toml</code>; the repository has no <code>requirements.txt</code>. The <code>[dev]</code> extra includes pytest, ruff, mypy plus the DashScope and Ollama vendor SDKs; <code>[full]</code> targets runtime environments and includes the vendor SDKs and local reranking dependencies. Configuration is loaded automatically from <code>.env</code>; at minimum you need to fill in <code>PENSHOT_LLM__DEFAULT__BASE_URL</code>, <code>API_KEY</code> and <code>MODEL_NAME</code>, and add <code>PENSHOT_EMBED__DEFAULT__*</code> when using RAG or memory features.</p>
<table>
<thead>
<tr><th>Variable group</th><th>Purpose</th></tr>
</thead>
<tbody>
<tr><td><code>PENSHOT_LLM__DEFAULT__*</code></td><td>BASE_URL, API_KEY, MODEL_NAME, TEMPERATURE and TIMEOUT of the primary model</td></tr>
<tr><td><code>PENSHOT_LLM__FALLBACK__*</code></td><td>Fallback vendor used when the primary model is unavailable or retries are exhausted</td></tr>
<tr><td><code>PENSHOT_EMBED__DEFAULT__*</code></td><td>Embedding model; the template defaults to <code>text-embedding-v4</code>, 1536 dimensions</td></tr>
<tr><td><code>PENSHOT_PROMPT_TEMPLATES__*</code></td><td>Template recall threshold, top_k, injection ceiling and cross-script read-only recall</td></tr>
<tr><td><code>PENSHOT_REDIS_*</code></td><td>Shared task records across processes; can be omitted for a single process</td></tr>
</tbody>
</table>
<p>Variable names use double underscores to express hierarchy: <code>DEFAULT</code> is the default profile and <code>FALLBACK</code> is the fallback profile. Keys also support indirect references via <code>${ENV_VAR}</code>. When connecting to a local Ollama, <code>BASE_URL</code> usually points to <code>http://localhost:11434/v1</code>.</p>
<h2>Project structure</h2>

```bash
story-shot-agent/
├── src/penshot/
│   ├── api/                    function_calls.py (SDK), rest_api.py (17 routes)
│   ├── app/                    FastAPI assembly, lifecycle, global exception handling
│   ├── config/                 config_loader / config_models / logging.yaml / settings.yaml
│   ├── neopen/
│   │   ├── agent/
│   │   │   ├── script_parser/  8 business agents: shot splitting / segmentation / conversion / review / guard
│   │   │   ├── asset_generator/asset plan, manifest backfill, character/prop/scene image generation
│   │   │   ├── model_adapter/  capability registry, routing rules, prompt adaptation, quality gates
│   │   │   └── workflow/       orchestration, nodes, state, decision, checkpoint, output repair
│   │   ├── task/               TaskFactory / TaskManager / AsyncTaskProcessor
│   │   ├── prompts/v1.x/       YAML templates in zh/ and en/; v2.x is an empty placeholder
│   │   ├── client/             LLM clients and AIConfig
│   │   ├── knowledge/          memory and knowledge base
│   │   └── shot_config.py      ShotConfig workflow parameters
│   ├── cli.py                  8 subcommands
│   ├── http_server.py          REST launcher
│   ├── mcp_server.py           MCP stdio service
│   ├── mcp_http_server.py      MCP HTTP integration service
│   └── logger.py               logging wrapper; level decided by config/logging.yaml
├── main.py                     service entry point
├── scripts/                    entrypoint, template migration, recall threshold calibration and ops scripts
├── examples/                   SDK, REST, MCP and workflow examples (08 is asset backfill)
└── tests/                      unit / integration / e2e / benchmarks
```

<table>
<thead>
<tr><th>Change target</th><th>Location</th></tr>
</thead>
<tbody>
<tr><td>Add an agent or node</td><td><code>neopen/agent/</code> plus <code>workflow/workflow_pipeline.py</code>, <code>workflow_nodes.py</code></td></tr>
<tr><td>Asset plan and backfill</td><td><code>neopen/agent/asset_generator/</code>, <code>scripts/asset_manifest_tool.py</code></td></tr>
<tr><td>Model capabilities and routing rules</td><td><code>neopen/agent/model_adapter/</code>, <code>config/settings.yaml</code></td></tr>
<tr><td>Adjust prompts</td><td><code>neopen/prompts/v1.x/zh/</code>, <code>v1.x/en/</code></td></tr>
<tr><td>Public interfaces</td><td><code>api/function_calls.py</code>, <code>api/rest_api.py</code></td></tr>
<tr><td>Tasks and state</td><td><code>neopen/task/task_models.py</code>, <code>task_factory.py</code></td></tr>
<tr><td>Workflow parameters</td><td><code>neopen/shot_config.py</code></td></tr>
<tr><td>Log level and format</td><td><code>config/logging.yaml</code></td></tr>
</tbody>
</table>
<p><code>api</code> only performs protocol adaptation; the SDK, REST and MCP all end up calling the same task factory. <code>app</code> handles application assembly, lifecycle and global exceptions. <code>neopen</code> carries the business logic, where <code>agent/workflow</code> defines the graph structure and node scheduling, and <code>task</code> defines task records, the queue and worker threads. New capabilities should preferably land in <code>neopen</code>, to avoid implementing the same logic separately in all three interface layers.</p>
<h2>Startup paths</h2>
<p>All three entry points ultimately load <code>penshot.app:app</code>, which then serves the <code>/api/v1</code> routes and the interactive docs at <code>/docs</code>. The differences lie in where parameters come from and in the process model.</p>
<table>
<thead>
<tr><th>Entry point</th><th>Parameters and behavior</th></tr>
</thead>
<tbody>
<tr><td><code>python main.py</code></td><td>Accepts <code>--host</code>, <code>--port</code>; reload and workers are read from config, and workers are forced to 1 when reload is enabled</td></tr>
<tr><td><code>python -m penshot.http_server</code></td><td>Additionally accepts <code>--max-concurrent</code>, <code>--queue-size</code>, <code>--reload</code>, passed to the application through environment variables</td></tr>
<tr><td><code>story-shot-agent serve-rest</code></td><td>CLI wrapper that accepts <code>--host</code>, <code>--port</code>, with <code>reload=False</code> fixed</td></tr>
<tr><td><code>docker run … neotems/penshot</code></td><td>The container entry point runs <code>scripts.entrypoint start</code>, then starts <code>main.py</code> using <code>PENSHOT_API__HOST</code> and <code>PENSHOT_API__PORT</code></td></tr>
</tbody>
</table>

<div class="mermaid">flowchart LR
    A1["python main.py"] --&gt; B["uvicorn / penshot.app:app"]
    A2["python -m penshot.http_server"] --&gt; B
    A3["story-shot-agent serve-rest"] --&gt; B
    A4["docker run / compose"] --&gt; A5["scripts.entrypoint start"]
    A5 --&gt; B
    B --&gt; C["FastAPI lifespan&lt;br/&gt;startup_with_recovery"]
    C --&gt; D["TaskFactory&lt;br/&gt;in-process queue"]
    D --&gt; E["MultiAgentPipeline&lt;br/&gt;12-node graph"]
    E --&gt; F["WorkflowOrchestrator&lt;br/&gt;LangGraph"]
    F --&gt; G["SQLite / in-memory checkpoint"]</div>

<p>The task queue, concurrency counters and callbacks are all in-process state. When running multiple workers without Redis, a task submitted to process A returns <code>not_found</code> when queried from process B; the startup log emits a warning. For horizontal scaling, configure sharding keys such as <code>PENSHOT_REDIS_URL</code> or <code>PENSHOT_REDIS_HOST</code>. Containers follow the same single-process model, so multi-replica deployments require shared Redis; see <a href="/docs/getting-started/docker">Docker Deployment</a> for details.</p>
<p>At application startup the FastAPI lifespan calls <code>startup_with_recovery</code>, creates the data directory and attempts to recover unfinished tasks. The checkpoint backend is chosen by <code>checkpoint_mode</code>: <code>auto</code> decides by environment, <code>memory</code> is valid only within the process, and <code>sqlite</code> writes to <code>data/checkpoints/</code>. The current implementation is write-only bookkeeping and does not resume from a checkpoint; <code>postgres</code> has only a config field and no corresponding backend.</p>
<p>The CLI has 8 subcommands: <code>breakdown</code>, <code>batch</code>, <code>status</code>, <code>result</code>, <code>cancel</code>, <code>queue-status</code>, <code>serve</code>, <code>serve-rest</code>. <code>serve</code> starts the MCP stdio service and <code>serve-rest</code> starts the REST service; the remaining commands create an SDK instance directly and are convenient for verifying a single task locally.</p>
<h2>Two-level state machine</h2>
<p>The task lifecycle is described by two layers of state: <code>TaskStatus</code> tracks whether the task is alive, with 8 values; <code>TaskStage</code> tracks stage progress, with 24 weighted stages that carry Chinese names. A failure in any processing step leads to <code>FAILED</code>; a half-finished result is never returned as success.</p>
<table>
<thead>
<tr><th>TaskStatus</th><th>Value</th><th>Meaning</th></tr>
</thead>
<tbody>
<tr><td>PENDING</td><td><code>pending</code></td><td>Created, waiting for scheduling</td></tr>
<tr><td>PROCESSING</td><td><code>processing</code></td><td>Being executed by a worker thread</td></tr>
<tr><td>SUCCESS</td><td><code>success</code></td><td>Successful terminal state</td></tr>
<tr><td>FAILED</td><td><code>failed</code></td><td>Failed terminal state</td></tr>
<tr><td>CANCELLED</td><td><code>cancelled</code></td><td>Cancelled terminal state</td></tr>
<tr><td>NOT_FOUND</td><td><code>not_found</code></td><td>Task does not exist</td></tr>
<tr><td>TIMEOUT</td><td><code>timeout</code></td><td>Timed out waiting for the result</td></tr>
<tr><td>UNKNOWN</td><td><code>unknown</code></td><td>Unknown state</td></tr>
</tbody>
</table>

<div class="mermaid">stateDiagram-v2
    [*] --&gt; PENDING: Task submitted (TaskFactory.submit)
    PENDING --&gt; PROCESSING: Queue dispatches to a worker thread
    PENDING --&gt; CANCELLED: Cancelled while queued
    PROCESSING --&gt; SUCCESS: Workflow completed
    PROCESSING --&gt; FAILED: Node failure or uncaught exception
    PROCESSING --&gt; CANCELLED: Cancelled during execution
    SUCCESS --&gt; [*]
    FAILED --&gt; [*]
    CANCELLED --&gt; [*]</div>

<p>The literal for the successful terminal state is <code>success</code>; <code>COMPLETED</code> does not exist. <code>completed</code> only appears in the stage details <code>stages_progress[*].status</code> to mean that a single stage finished, and cannot be used to judge the task's terminal state.</p>
<p>Each <code>TaskStage</code> contains a code, a Chinese name and a weight from 0–100; the weights are used to estimate overall progress. <code>init</code>, <code>processing</code> and <code>error_handling</code> have weight 0, and the other stages increase in processing order. Asset generation and model routing have no standalone stage; their time is folded into the parsing and conversion ranges.</p>
<table>
<thead>
<tr><th>Stage group</th><th>Stage code</th><th>Weight</th></tr>
</thead>
<tbody>
<tr><td>Script parsing</td><td><code>parsing_start</code> / <code>parsing_script</code> / <code>parsing_complete</code></td><td>0 / 10 / 15</td></tr>
<tr><td>Shot splitting</td><td><code>segment_start</code> / <code>segmenting</code> / <code>segment_complete</code></td><td>15 / 25 / 30</td></tr>
<tr><td>Video segmentation</td><td><code>split_start</code> / <code>splitting</code> / <code>split_complete</code></td><td>30 / 45 / 50</td></tr>
<tr><td>Prompt conversion</td><td><code>convert_start</code> / <code>converting</code> / <code>convert_complete</code></td><td>50 / 65 / 70</td></tr>
<tr><td>Quality review</td><td><code>audit_start</code> / <code>auditing</code> / <code>audit_complete</code></td><td>70 / 80 / 85</td></tr>
<tr><td>Continuity check</td><td><code>continuity_start</code> / <code>continuity_checking</code> / <code>continuity_complete</code></td><td>85 / 92 / 95</td></tr>
<tr><td>Output</td><td><code>output_start</code> / <code>output_generating</code> / <code>complete</code></td><td>95 / 98 / 100</td></tr>
</tbody>
</table>

<div class="mermaid">flowchart LR
    A["init / processing&lt;br/&gt;weight 0"] --&gt; B["Parsing&lt;br/&gt;0 → 15"]
    B --&gt; C["Shot splitting&lt;br/&gt;15 → 30"]
    C --&gt; D["Video segmentation&lt;br/&gt;30 → 50"]
    D --&gt; E["Prompt conversion&lt;br/&gt;50 → 70"]
    E --&gt; F["Quality review&lt;br/&gt;70 → 85"]
    F --&gt; G["Continuity check&lt;br/&gt;85 → 95"]
    G --&gt; H["Output&lt;br/&gt;95 → 100"]
    H --&gt; I["complete&lt;br/&gt;100"]
    A -.-&gt; J["error_handling&lt;br/&gt;weight 0"]</div>

<p>The <code>current_stage</code>, <code>stage_name</code>, <code>progress</code> and <code>stages_progress</code> returned by <code>GET /api/v1/status/{task_id}</code> all come from this stage system. Each stage also has four substates — <code>pending</code>, <code>processing</code>, <code>completed</code> and <code>failed</code> — which drive the frontend progress bar.</p>
<p>When a task is submitted, <code>TaskFactory.submit</code> first creates the task record and sets it to <code>PENDING</code>, then enqueues it asynchronously; once a worker thread picks it up, the status becomes <code>PROCESSING</code>, and each node writes stage details before and after execution. The cancel API only affects tasks that have not reached a terminal state and returns 400 for finished tasks. A wait timeout affects only the caller and does not terminate the background workflow, so <code>wait_for_result</code> may return <code>None</code> while the task keeps running.</p>
<p>Stage weights are progress estimates, not proportions of elapsed time. A stage worth 10 weight units may finish quickly, or it may linger at some intermediate percentage for a long time; <code>progress</code> is for display only and must not be used to predict the remaining time.</p>
<h2>Workflow assembly</h2>
<p>The core pipeline is built by <code>MultiAgentPipeline</code>, with 12 nodes registered in the LangGraph graph: 8 business nodes <code>parse_script</code>, <code>generate_assets</code>, <code>segment_shot</code>, <code>split_video</code>, <code>convert_prompt</code>, <code>route_model</code>, <code>audit_quality</code>, <code>continuity_check</code>, plus 4 control nodes <code>loop_check</code>, <code>human_intervention</code>, <code>error_handler</code>, <code>generate_output</code>. The terminal state uses LangGraph's <code>END</code>, which is not a registered node.</p>
<p><code>WorkflowOrchestrator</code> is responsible only for structural definitions: <code>add_node(name, node)</code> registers a callable that receives and returns <code>WorkflowState</code>, <code>add_edge</code> defines fixed transitions, and <code>add_conditional_edge(source, condition, mapping)</code> selects the target according to the decision function's return value. The assembly order is <code>build(state_schema=WorkflowState)</code>, <code>validate()</code>, <code>compile(checkpointer=saver)</code>; the entry is fixed at <code>parse_script</code> and the endpoint is <code>END</code>.</p>
<p>Conditional edges use 8 decision states: <code>success</code>, <code>valid</code>, <code>needs_retry</code>, <code>needs_repair</code>, <code>needs_human</code>, <code>needs_asset_edit</code>, <code>failed</code>, <code>abort</code>. When the quality review does not pass, the flow returns to <code>convert_prompt</code> for repair; the continuity check routes to parsing, splitting, cutting or conversion depending on the problem source; asset issues go to <code>needs_asset_edit</code>, where human intervention collects asset prompt edits and then reruns asset generation.</p>
<p><code>loop_check</code> is the unified re-entry gate: after splitting, segmentation, conversion and routing succeed, the flow enters the loop check first and then jumps back upstream or continues to review according to the decision. Node-level limits are 2–5 times and stage-level limits are 2–3 times; the global ceiling is <code>ShotConfig.max_total_loops × 2</code>, which is 20 × 2 = 40 by default. Once a limit is exceeded there is no further fallback; the flow moves to error handling or human intervention, preventing unlimited retries.</p>
<p>Checkpoints are isolated by <code>script_id</code> and <code>task_id</code>, and what is saved is the LangGraph state rather than the final result. There is currently no "resume from checkpoint" entry point; checkpoints are used only for write-ahead bookkeeping and diagnostics. After changing the structure of <code>WorkflowState</code>, old checkpoints may fail to deserialize, so during development you can switch to <code>checkpoint_mode=&quot;memory&quot;</code> or clear the corresponding directory.</p>

<div class="mermaid">graph TD
    subgraph "Agent collaboration graph"
        A[Script parsing&lt;br/&gt;ScriptParserAgent]
        B[Asset generation&lt;br/&gt;AssetGeneratorAgent]
        C[Shot splitting&lt;br/&gt;ShotSegmenterAgent]
        D[Video segmentation&lt;br/&gt;VideoSplitterAgent]
        E[Prompt conversion&lt;br/&gt;PromptConverterAgent]
        F[Model routing&lt;br/&gt;ModelRouter]
        G[Quality review&lt;br/&gt;QualityAuditorAgent]
        H[Continuity guardian&lt;br/&gt;ContinuityGuardian]
        A --&gt;|Structured script| B
        B --&gt;|Asset plan| C
        C --&gt;|Shot sequence| D
        D --&gt;|Fragment sequence| E
        E --&gt;|Bilingual prompts| F
        F --&gt;|Routing and adaptation| G
        G --&gt;|11 checks| H
    end</div>

<p>Each agent follows an "abstract base class + LLM implementation + rule implementation + factory" structure, and the public wrapper classes live in <code>neopen/agent/*_agent.py</code>. Two degradation paths are currently wired at runtime: prompt conversion falls back to the template converter when a single fragment fails, and video splitting falls back to rule-based splitting for the whole shot when an exception occurs. The rule-validation path of script parsing is implemented but its call is commented out, and <code>use_local_rules</code> is a reserved switch that must not be treated as a working capability. Asset generation only produces a plan while <code>image.default.enabled=false</code> and calls no image-generation API.</p>
<h2>Adding an agent</h2>
<p>It is recommended to follow the existing structure and wire things up in three steps.</p>
<p><strong>Create the subpackage.</strong> Add <code>my_agent/</code> under <code>neopen/agent/</code>, containing the abstract base class, LLM implementation, rule implementation, factory and Pydantic models. The base class extends <code>BaseAgent</code> (pure rules) or <code>BaseLLMAgent</code> (with LLM retry and cache interfaces).</p>

```python
from penshot.neopen.agent.base_agent import BaseAgent

class MyBaseAgent(BaseAgent):
    def process(self, *args, **kwargs):
        raise NotImplementedError
```

<p><strong>Declare state and node methods.</strong> <code>WorkflowState</code> is composed of <code>InputState</code>, <code>DomainState</code>, <code>ExecutionState</code>, <code>ErrorState</code>, <code>ConfigState</code> and <code>OutputState</code>; new fields go into the corresponding nested model. Node methods live in <code>WorkflowNodes</code>, with the uniform signature of receiving and returning <code>WorkflowState</code>.</p>

```python
def my_node(self, state: WorkflowState) -> WorkflowState:
    state.domain.my_results = self.my_agent.process(state.domain.parsed_script)
    return state
```

<p><strong>Register with the orchestration graph.</strong> Construct the agent in <code>_init_agents</code> and pass it into <code>WorkflowNodes</code>, then attach the node and conditional edges in <code>_build_workflow</code> or <code>_build_workflow_structure</code>.</p>

```text
orchestrator.add_node(
    "my_node",
    lambda graph_state: self.workflow_nodes.my_node(graph_state)
)
orchestrator.add_conditional_edge(
    "my_node",
    lambda graph_state: self.decision_funcs.decide_after_my_node(graph_state),
    {
        PipelineState.SUCCESS: PipelineNode.CONVERT_PROMPT.value,
        PipelineState.NEEDS_RETRY: "my_node",
        PipelineState.FAILED: PipelineNode.ERROR_HANDLER.value,
    }
)
```

<p>Node methods must not swallow exceptions: recoverable problems should be written to the error list of <code>ExecutionState</code> and return a repair state, while unrecoverable exceptions are left to <code>error_handler</code>. Otherwise the conditional edge receives an unknown state and the graph aborts at runtime. After adding an agent, add at least one <code>tests/unit</code> case covering normal input, empty input and LLM failure fallback.</p>

<div class="mermaid">flowchart LR
    A["New agent subpackage&lt;br/&gt;base / llm / rule / factory / models"] --&gt; B["Extend BaseAgent&lt;br/&gt;or BaseLLMAgent"]
    B --&gt; C["Declare fields in the&lt;br/&gt;nested WorkflowState models"]
    C --&gt; D["Add the node method&lt;br/&gt;in WorkflowNodes"]
    D --&gt; E["WorkflowOrchestrator&lt;br/&gt;add_node / add_conditional_edge"]
    E --&gt; F["Add YAML templates&lt;br/&gt;v1.x/zh and en"]
    F --&gt; G["pytest + run the pipeline standalone"]</div>

<h2>Adding a prompt template</h2>
<p>Templates live in <code>neopen/prompts/v1.x/zh/</code>, with the English versions in <code>v1.x/en/</code>, one YAML file per agent. The top level always contains <code>version</code> and <code>changelog</code>, and each template section consists of the three fields <code>name</code>, <code>description</code> and <code>template</code>.</p>

```yaml
version: "1.3"
changelog: |
  - 2026-03-30: 添加 history_hint 参数
my_agent_system:
  name: "my_agent_prompt"
  description: "自定义智能体系统提示词"
  template: |
    输出 JSON，结构如下：
    {{ "items": [] }}
    输入剧本：{input}
```

<p>Template rendering uses Python <code>.format()</code>: placeholders use single braces, and literal braces must be doubled as <code>{{ }}</code>. The read entry points are <code>PromptManager.get_prompt(name)</code> and <code>get_name_prompt(name)</code>, which locate the file by "version + language" internally, support matching after stripping the <code>_prompt</code> suffix, and keep an in-process cache of up to 1024 entries. The global manager defaults to <code>version=&quot;v1.x&quot;</code>; the <code>v2.x</code> directory exists but is empty and must not be treated as an enabled template system.</p>
<p>The matching order is: cache key name, <code>name</code> field, then the name with the <code>_prompt</code> suffix removed. A missing template name raises <code>KeyError</code> rather than silently returning an empty string. Templates are looked up separately per language directory, with no cross-language fallback; after adding a template you should add both Chinese and English versions, otherwise switching <code>ShotLanguage</code> raises <code>KeyError</code> because no template is found.</p>
<p>0.4.4 changed the template recall criteria, so old templates need a one-off migration script. By default it is a dry run that only prints statistics; add <code>--apply</code> after confirming to back up and rewrite:</p>

```bash
python scripts/migrate_prompt_templates_044.py
python scripts/migrate_prompt_templates_044.py --script-id SID
python scripts/migrate_prompt_templates_044.py --apply
```

<p>When adding an agent, three places usually need to change together: the agent constructor, the dependency injection in <code>WorkflowNodes</code>, and the corresponding template key in YAML. Adding a template without calling code has no effect; adding code without a template fails on the first LLM call because no template is found.</p>
<h2>Debugging</h2>
<p>Log level and format are configured in <code>config/logging.yaml</code>. Business code imports the module-level functions directly; there is no <code>set_level</code> module function and none is needed.</p>

```python
from penshot.logger import debug, info, warning, error, log_with_context, log_performance

info("开始调试")
log_with_context("INFO", "带上下文的日志", {"task_id": "TSK001"})
log_performance("parse_script", 1234.5)
```

<p>Running the pipeline standalone requires preparing <code>ShotConfig</code> and <code>TaskManager</code> first, then constructing <code>MultiAgentPipeline</code>. To debug a single node, construct <code>WorkflowState</code> directly and call the <code>WorkflowNodes</code> methods, avoiding a full run of the whole chain.</p>

```python
from penshot.neopen.agent.workflow.workflow_pipeline import MultiAgentPipeline

pipeline = MultiAgentPipeline(
    script_id="debug-001",
    task_id="TSK-DEBUG-001",
    config=shot_config,
    task_manager=task_manager,
)
result = await pipeline.run_process(raw_script, shot_config)
```

<table>
<thead>
<tr><th>Symptom</th><th>Where to look</th></tr>
</thead>
<tbody>
<tr><td>A task stays in <code>pending</code> for a long time</td><td>Concurrency is full and the task is queued; or submission and query happen in different processes</td></tr>
<tr><td><code>not_found</code> when querying with multiple workers</td><td>Redis is not configured, so task records are not shared across processes</td></tr>
<tr><td>Prompts get truncated</td><td><code>ShotConfig.max_prompt_length</code> defaults to 200; the counting basis for triggering the check and for the truncation action differ</td></tr>
<tr><td>Prop information is lost</td><td>Check <code>GlobalMetadata.key_props</code> and how it is passed through the parsing, splitting and conversion stages</td></tr>
<tr><td>Switching the model has no effect</td><td>Verify that <code>BASE_URL</code>, <code>API_KEY</code> and <code>MODEL_NAME</code> all belong to the same vendor; the routing target is decided by <code>settings.yaml</code></td></tr>
<tr><td>Routing result is empty</td><td>Check <code>routing.enabled</code> and the capability registry; a routing failure does not block the main flow but <code>route_plan</code> is <code>null</code></td></tr>
<tr><td>Asset plan not generated</td><td>Confirm the parsed output contains character/prop/scene entities; with <code>image.default.enabled=false</code> only the plan is output</td></tr>
</tbody>
</table>
<p>For debugging that does not depend on an LLM, prefer the unit tests and mocks under <code>tests/unit</code>; when a runnable scenario is needed, pick the smallest example from <code>examples/sdk/01</code> to <code>08</code>, with asset handoff covered by <code>08_asset_handoff.py</code>. The repository has no mock-data module such as <code>penshot.agent.mock_data</code>.</p>
<h2>Further reading</h2>
<p>For the inputs, outputs and failure handling of each workflow node see <a href="/docs/core-design/nodes">Workflow Nodes</a>; for checkpoints and recovery see <a href="/docs/core-design/checkpoint">Checkpoints and Recovery</a>; for API usage and deployment parameters see <a href="/docs/integrations/integration">Integration Guide</a> and <a href="/docs/getting-started/docker">Docker Deployment</a>. The source code and version history are authoritative in the <a href="https://github.com/neopen/story-shot-agent">GitHub repository</a>.</p>
