---
title: "Integration Guide"
sidebar_label: "Integration Guide"
description: "How to integrate PenShot through the Python SDK, REST API and MCP: parameters, return structures and notes on wiring in the asset manifest; the repository also contains LangGraph/A2A examples."
keywords: ["PenShot integration","Python SDK","REST API","MCP","A2A","LangGraph","API reference","async calls","asset_manifest"]
---

<p>PenShot offers three official integration paths: the Python SDK, the REST API and the MCP Server; the repository's <code>examples</code> directory also contains LangGraph and A2A wrapper examples. For environment setup and your first task, see <a href="/docs/getting-started/quick-start">Quick Start</a>.</p>

<h2>Integration paths</h2>
<table>
<thead>
<tr><th>Path</th><th>Use case</th><th>Entry point</th></tr>
</thead>
<tbody>
<tr><td>Python SDK</td><td>Embed into your own Python service when you need callbacks, batches or dynamic concurrency</td><td><code>penshot.api.PenshotFunction</code>, 13 public methods</td></tr>
<tr><td>REST API</td><td>Decoupled frontend and backend, cross-language calls, or a direct internal service</td><td><code>/api/v1</code>, 17 endpoints</td></tr>
<tr><td>MCP Server</td><td>Mount into MCP clients such as Claude Desktop and Cursor</td><td>7 tools, stdio or HTTP</td></tr>
<tr><td>Docker</td><td>Deploy the REST service standalone or host it on a container platform</td><td><code>neotems/penshot</code></td></tr>
<tr><td>LangGraph / A2A</td><td>Orchestration examples inside a larger workflow</td><td><code>examples/</code>, not a built-in product protocol</td></tr>
</tbody>
</table>

<div class="mermaid">flowchart LR
    A["Business code"] --&gt; B["Python SDK"]
    A --&gt; C["REST API"]
    D["MCP client"] --&gt; E["MCP Server"]
    E --&gt; B
    B --&gt; F["TaskFactory task pool"]
    C --&gt; F
    F --&gt; G["Eight-stage workflow"]
    G --&gt; H["PenshotResult / JSON result"]</div>

<p>The SDK, REST and MCP all end up in the same task model; the difference is the protocol adaptation layer. Docker runs the same REST application, it only packages the process and its dependencies into a container. REST and MCP require no extra business logic; when you need custom authentication, billing or routing, embed the SDK in your own service. For container startup, Redis and persistence configuration, see <a href="/docs/getting-started/docker">Docker Deployment</a>.</p>
<p>The built-in REST middleware only covers CORS, request context and the processing-time response header (<code>X-Process-Time</code>); it does not provide authentication, rate limiting or TLS. For public deployments these should be added at the gateway or reverse proxy layer; the permission boundary of the SDK and MCP is determined by the host process.</p>

<h2>Installation and configuration</h2>

```bash
pip install penshot

# 通义千问 / Ollama 厂商 SDK + 本地重排序
pip install "penshot[full]"

# 仅容器场景需要的厂商 SDK
pip install "penshot[docker]"
```

<p>Core dependencies already include <code>langchain-openai</code>, so OpenAI-compatible endpoints work out of the box; DashScope and <code>langchain-ollama</code> live in optional groups. When the corresponding vendor dependency is missing, the request fails with an error instead of silently switching models. Minimal configuration goes in the <code>.env</code> file at the project root and is loaded automatically when <code>penshot.config</code> is imported. The chat model is required; the embedding model is needed when using memory or semantic retrieval; Redis is only used for multi-process task records and short-term memory sharing.</p>
<table>
<thead>
<tr><th>Variable group</th><th>Purpose</th><th>Requirement</th></tr>
</thead>
<tbody>
<tr><td><code>PENSHOT_LLM__DEFAULT__*</code></td><td>BASE_URL, API_KEY, MODEL_NAME</td><td>Required</td></tr>
<tr><td><code>PENSHOT_LLM__FALLBACK__*</code></td><td>Fallback vendor used when the primary model is unavailable</td><td>Optional</td></tr>
<tr><td><code>PENSHOT_EMBED__DEFAULT__*</code></td><td>Embedding model URL, key and model name</td><td>Required for memory</td></tr>
<tr><td><code>PENSHOT_REDIS_URL</code></td><td>Multi-process task records and short-term memory sharing</td><td>Required for multi-process</td></tr>
</tbody>
</table>
<p>Levels in variable names are separated by double underscores, and <code>DEFAULT</code> and <code>FALLBACK</code> are two model profiles. For the full set of keys, vendor examples and <code>${ENV_VAR}</code> references, see the configuration section of Quick Start.</p>

<h2>Python SDK</h2>
<h3>Construction and instances</h3>
<table>
<thead>
<tr><th>Parameter</th><th>Type</th><th>Default</th><th>Description</th></tr>
</thead>
<tbody>
<tr><td><code>config</code></td><td><code>ShotConfig</code></td><td><code>None</code></td><td>Workflow parameters; the default configuration is used when <code>None</code></td></tr>
<tr><td><code>language</code></td><td><code>ShotLanguage</code></td><td><code>ZH</code></td><td>Output language; supports <code>ZH</code> and <code>EN</code></td></tr>
<tr><td><code>max_concurrent</code></td><td><code>int</code></td><td><code>10</code></td><td>Maximum number of concurrent tasks</td></tr>
<tr><td><code>queue_size</code></td><td><code>int</code></td><td><code>1000</code></td><td>Upper bound on queued tasks</td></tr>
</tbody>
</table>
<p><code>create_penshot_agent(config=None, language=ZH, max_concurrent=10, queue_size=1000)</code> is an equivalent convenience function. Creating an instance starts a background event loop thread, so <code>shutdown()</code> should be called before the process exits.</p>

<h3>The 13 public methods</h3>
<table>
<thead>
<tr><th>Method</th><th>Key parameters and defaults</th><th>Returns</th></tr>
</thead>
<tbody>
<tr><td><code>breakdown_script</code></td><td><code>script_text, script_id=None, style=None, language=None, wait_timeout=300.0, priority=NORMAL, asset_manifest=None</code></td><td><code>PenshotResult</code> or <code>None</code> (wait timed out)</td></tr>
<tr><td><code>breakdown_script_async</code></td><td><code>script_text, script_id=None, style=None, language=None, callback=None, priority=NORMAL, asset_manifest=None</code></td><td><code>str</code> task_id; a regular function, not a coroutine</td></tr>
<tr><td><code>batch_breakdown</code></td><td><code>scripts, language=None, wait_timeout=600.0, priority=NORMAL, asset_manifests=None</code></td><td><code>List[PenshotResult]</code></td></tr>
<tr><td><code>batch_breakdown_async</code></td><td><code>scripts, language=None, max_concurrent=3, priority=NORMAL, asset_manifests=None</code></td><td>Coroutine returning <code>List[PenshotResult]</code></td></tr>
<tr><td><code>get_task_status</code></td><td><code>task_id</code></td><td><code>dict</code> or <code>None</code>, containing <code>status</code>, <code>stage_name</code>, <code>progress</code></td></tr>
<tr><td><code>get_task_result</code></td><td><code>task_id</code></td><td><code>PenshotResult</code> or <code>None</code></td></tr>
<tr><td><code>wait_for_result</code></td><td><code>task_id, timeout=300.0</code></td><td>Blocks until done; returns <code>None</code> on timeout</td></tr>
<tr><td><code>wait_for_result_async</code></td><td><code>task_id, timeout=300.0, poll_interval=0.5</code></td><td>Coroutine; requires <code>await</code></td></tr>
<tr><td><code>cancel_task</code></td><td><code>task_id</code></td><td><code>bool</code></td></tr>
<tr><td><code>get_queue_status</code></td><td>None</td><td>Queue length, concurrency usage and other status</td></tr>
<tr><td><code>get_stats</code></td><td>None</td><td>Submission, success and failure counts</td></tr>
<tr><td><code>set_max_concurrent</code></td><td><code>max_concurrent</code></td><td><code>None</code>; adjusts the concurrency limit at runtime</td></tr>
<tr><td><code>shutdown</code></td><td>None</td><td><code>None</code>; waits for in-flight tasks, then stops the background loop</td></tr>
</tbody>
</table>
<p><code>script_id</code> is a correlation ID defined by the caller; multiple requests belonging to the same script can pass the same value. The real <code>task_id</code> is returned by the submit method. Priorities come from <code>TaskPriority</code>: <code>LOW=1</code>, <code>NORMAL=2</code>, <code>HIGH=3</code>, <code>CRITICAL=4</code>.</p>

<h3>Sync and async</h3>

```python
from penshot import ShotLanguage
from penshot.api import create_penshot_agent

agent = create_penshot_agent(language=ShotLanguage.ZH, max_concurrent=5)
try:
    task_id = agent.breakdown_script_async(script, script_id="demo-001")
    result = agent.wait_for_result(task_id, timeout=600.0)
finally:
    agent.shutdown()
```

<p><code>breakdown_script_async()</code> only submits and returns immediately without blocking; <code>wait_for_result_async()</code> is the coroutine. In an asyncio environment call <code>await wait_for_result_async(task_id)</code> directly and do not apply <code>await</code> to the submit method. The callback parameter is a regular function that receives a <code>PenshotResult</code> and is triggered when the task completes.</p>
<p><code>breakdown_script()</code> is a synchronous "submit + wait" wrapper that waits 300 seconds by default and returns <code>None</code> on timeout; the workflow itself is bounded by the input state <code>timeout</code> (600 seconds by default), and <code>ShotConfig.workflow_timeout</code> (1800 seconds by default) only serves as a fallback when no input timeout is set. The synchronous wait limit should be smaller than the total task budget, so that the outer call does not return while the inner work is still running.</p>
<table>
<thead>
<tr><th>Scenario</th><th>Recommended approach</th><th>Notes</th></tr>
</thead>
<tbody>
<tr><td>Short scripts, script debugging</td><td><code>breakdown_script</code></td><td>Handle the <code>None</code> return</td></tr>
<tr><td>Web services, long scripts</td><td><code>breakdown_script_async</code> plus wait or poll</td><td>Do not <code>await</code> the submit method</td></tr>
<tr><td>Multiple concurrent scripts</td><td><code>batch_breakdown_async</code></td><td>Use <code>max_concurrent</code> to control batch concurrency</td></tr>
</tbody>
</table>

<h3>Result object</h3>
<table>
<thead>
<tr><th>Field</th><th>Type</th><th>Description</th></tr>
</thead>
<tbody>
<tr><td><code>task_id</code></td><td><code>str</code></td><td>Task ID, prefixed with <code>TSK</code></td></tr>
<tr><td><code>success</code></td><td><code>bool</code></td><td>Whether the task succeeded</td></tr>
<tr><td><code>status</code></td><td><code>TaskStatus</code></td><td>Task status enum, not a plain string</td></tr>
<tr><td><code>data</code></td><td><code>dict</code></td><td>Business result; the storyboard data entry point is <code>data[&quot;instructions&quot;]</code></td></tr>
<tr><td><code>error</code></td><td><code>str</code> or <code>None</code></td><td>Failure reason</td></tr>
<tr><td><code>processing_time_ms</code></td><td><code>int</code></td><td>Processing time in milliseconds</td></tr>
</tbody>
</table>
<p><code>data</code> is the final output object of the workflow; the common keys are listed below:</p>
<table>
<thead>
<tr><th>Key</th><th>Content</th></tr>
</thead>
<tbody>
<tr><td><code>instructions</code></td><td>Storyboard instruction package; <code>fragments</code>, <code>metadata</code>, <code>project_info</code>, <code>route_plan</code>, <code>asset_plan</code>, <code>asset_manifest</code></td></tr>
<tr><td><code>script_analysis</code> / <code>shot_sequence</code> / <code>fragment_sequence</code></td><td>Intermediate output of each stage</td></tr>
<tr><td><code>audit_report</code></td><td>Quality audit report; <code>metadata.quality_gate</code> gives the quality gate verdict</td></tr>
<tr><td><code>continuity_issues</code></td><td>List of continuity check issues</td></tr>
<tr><td><code>consistency_contract</code></td><td>Global consistency contract</td></tr>
<tr><td><code>asset_generation</code></td><td>Asset generation report with per-asset status and statistics</td></tr>
<tr><td><code>asset_plan</code> / <code>asset_manifest</code></td><td>Asset plan and fill-back manifest</td></tr>
<tr><td><code>warnings</code> / <code>metadata.quality_gate</code></td><td>Release warnings and quality gate markers</td></tr>
</tbody>
</table>
<p>Each fragment in <code>fragments</code> contains <code>fragment_id</code>, <code>prompt</code>, <code>negative_prompt</code>, <code>duration</code>, <code>model</code>, <code>style</code> and an audio object. <code>route_plan</code> is an object when routing is enabled and may be <code>null</code> on failure or when routing is off; <code>blocked_fragments</code> lists fragments that failed the quality gate and need downstream handling. <code>data</code> only contains business content in successful results, so check <code>success</code> first and guard against null values for <code>instructions</code> and <code>fragments</code>.</p>

<h3>Asset fill-back with asset_manifest</h3>
<p>By default the workflow only outputs the declarative <code>asset_plan</code> and does not call any image generation API. After downstream finishes generating character, prop and scene assets, it passes the <code>asset_manifest</code> back, and the workflow replaces placeholders with real asset references and skips duplicate generation.</p>
<table>
<thead>
<tr><th>Field</th><th>Required</th><th>Description</th></tr>
</thead>
<tbody>
<tr><td><code>schema_version</code></td><td>No</td><td>Defaults to <code>0.4.4</code>, consistent with the <code>asset_plan</code> contract version</td></tr>
<tr><td><code>bindings[]</code></td><td>Yes</td><td><code>asset_id</code>, <code>asset_ref</code>, <code>view</code>, <code>model</code>, <code>seed</code>, <code>checksum</code>, <code>source</code>, <code>revision</code> and so on</td></tr>
<tr><td><code>asset_id_map</code></td><td>No</td><td>Mapping from canonical PenShot IDs to actual downstream IDs</td></tr>
</tbody>
</table>

```text
manifest = {
    "schema_version": "0.4.4",
    "bindings": [
        {
            "asset_id": "char_001",
            "view": "front",
            "asset_ref": "oss://bucket/assets/char_001_front.png",
            "model": "flux-1.1-pro",
        }
    ],
}

task_id = agent.breakdown_script_async(script, asset_manifest=manifest)
result = agent.wait_for_result(task_id, timeout=600.0)
```

<ul>
<li>Batch methods use <code>asset_manifests</code>, matched by index to <code>scripts</code>; individual entries may be <code>None</code>, but the lengths must match.</li>
<li>After the manifest is passed back, the <code>status</code> of the corresponding asset in <code>asset_plan</code> becomes <code>generated</code> and <code>asset_ref</code> points to the downstream asset; assets without a match stay <code>pending</code>.</li>
<li>The manifest only covers existing assets; it never adds or removes asset specifications. To change prompts, use manual asset editing, and the edits accumulate in <code>execution.asset_prompt_edits</code>.</li>
<li><code>bindings</code> also accepts the <code>assets</code> alias; use one or the other, never both.</li>
</ul>
<p>For the full field set, the two modes (direct consumption and fill-back) and failure degradation rules, see <a href="/docs/advanced/asset-handoff">Asset Plan and Handoff</a>; for first-frame references and image-to-video calls, see <a href="/docs/advanced/first-frame">First Frame and Image-to-Video</a>.</p>

<h3>Task status</h3>
<table>
<thead>
<tr><th>Status</th><th>Value</th><th>Meaning</th></tr>
</thead>
<tbody>
<tr><td><code>PENDING</code></td><td><code>pending</code></td><td>Submitted, waiting to be processed</td></tr>
<tr><td><code>PROCESSING</code></td><td><code>processing</code></td><td>Processing</td></tr>
<tr><td><code>SUCCESS</code></td><td><code>success</code></td><td>Successful terminal state</td></tr>
<tr><td><code>FAILED</code></td><td><code>failed</code></td><td>Failed terminal state</td></tr>
<tr><td><code>CANCELLED</code></td><td><code>cancelled</code></td><td>Cancelled terminal state</td></tr>
<tr><td><code>NOT_FOUND</code></td><td><code>not_found</code></td><td>Task does not exist or has expired</td></tr>
<tr><td><code>TIMEOUT</code></td><td><code>timeout</code></td><td>Task timed out</td></tr>
<tr><td><code>UNKNOWN</code></td><td><code>unknown</code></td><td>Unknown status</td></tr>
</tbody>
</table>
<p>The successful terminal state is <code>SUCCESS</code>; <code>COMPLETED</code> does not exist. Polling should end on <code>success</code>, <code>failed</code> or <code>cancelled</code>, and stop retrying on <code>not_found</code>. <code>TaskStatus</code> is a string enum, so <code>TaskStatus.SUCCESS == &quot;success&quot;</code> holds, but for comparisons it is better to take <code>.value</code> consistently or compare directly against enum members.</p>
<p>The <code>progress</code> returned by <code>get_task_status()</code> accumulates by stage weight: parsing 0–15, breakdown 15–30, segmentation 30–50, conversion 50–70, audit 70–85, continuity 85–95, output 95–100. Asset generation and model routing are not listed as separate task stages; their time is folded into the adjacent stages. <code>stages_progress</code> is keyed by stage name and contains per-stage <code>progress</code> and <code>status</code>; a stage-level <code>completed</code> only means that stage finished and is unrelated to the task status enum.</p>

<h2>REST API</h2>
<p>The built-in REST service is implemented with FastAPI and uses the fixed route prefix <code>/api/v1</code>. Once started you can open <code>/docs</code> for interactive documentation, with no need to write a wrapper layer.</p>

```bash
story-shot-agent serve-rest --host 0.0.0.0 --port 8000

# 等价入口
python -m penshot.http_server --port 8000
```

<h3>The 17 endpoints</h3>
<table>
<thead>
<tr><th>Category</th><th>Method</th><th>Path</th><th>Description</th></tr>
</thead>
<tbody>
<tr><td>Storyboard generation</td><td>POST</td><td><code>/api/v1/storyboard</code></td><td>Async submit, returns <code>task_id</code> immediately; at most 50 per batch</td></tr>
<tr><td>Storyboard generation</td><td>POST</td><td><code>/api/v1/storyboard/sync</code></td><td>Synchronous generation, waits 300 seconds by default</td></tr>
<tr><td>Storyboard generation</td><td>POST</td><td><code>/api/v1/storyboard/batch</code></td><td>Async batch submit, up to 50 scripts</td></tr>
<tr><td>Storyboard generation</td><td>POST</td><td><code>/api/v1/storyboard/batch/sync</code></td><td>Synchronous batch generation, up to 20 scripts</td></tr>
<tr><td>Batch tasks</td><td>GET</td><td><code>/api/v1/batch/status/{batch_id}</code></td><td>Batch status</td></tr>
<tr><td>Batch tasks</td><td>GET</td><td><code>/api/v1/batch/result/{batch_id}</code></td><td>Batch result</td></tr>
<tr><td>Single task</td><td>GET</td><td><code>/api/v1/status/{task_id}</code></td><td>Task status and stage progress</td></tr>
<tr><td>Single task</td><td>GET</td><td><code>/api/v1/result/{task_id}</code></td><td>Task result</td></tr>
<tr><td>Single task</td><td>DELETE</td><td><code>/api/v1/task/{task_id}</code></td><td>Cancel a task</td></tr>
<tr><td>Single task</td><td>GET</td><td><code>/api/v1/tasks</code></td><td>Task list, supports <code>limit</code> and <code>offset</code></td></tr>
<tr><td>Operations</td><td>GET</td><td><code>/api/v1/queue/status</code></td><td>Queue status</td></tr>
<tr><td>Operations</td><td>GET</td><td><code>/api/v1/stats</code></td><td>Runtime statistics</td></tr>
<tr><td>Operations</td><td>GET</td><td><code>/api/v1/pending-tasks</code></td><td>Unfinished tasks, supports <code>max_age_hours</code></td></tr>
<tr><td>Operations</td><td>POST</td><td><code>/api/v1/recover-tasks</code></td><td>Recover unfinished tasks</td></tr>
<tr><td>Operations</td><td>GET</td><td><code>/api/v1/config</code></td><td>Default <code>ShotConfig</code></td></tr>
<tr><td>Operations</td><td>GET</td><td><code>/api/v1/languages</code></td><td>Supported languages</td></tr>
<tr><td>Operations</td><td>GET</td><td><code>/api/v1/health</code></td><td>Health check, aggregating statistics and queue</td></tr>
</tbody>
</table>

<h3>Request models</h3>
<table>
<thead>
<tr><th>Endpoint</th><th>Fields</th><th>Description</th></tr>
</thead>
<tbody>
<tr><td><code>/storyboard</code></td><td><code>script</code> (required), <code>style</code>, <code>config</code>, <code>callback_url</code>, <code>script_id</code>, <code>language</code>, <code>asset_manifest</code></td><td><code>style</code> defaults to <code>realistic</code>, <code>language</code> defaults to <code>zh</code></td></tr>
<tr><td><code>/storyboard/sync</code></td><td><code>script</code> (required), <code>script_id</code>, <code>language</code>, <code>config</code>, <code>timeout</code> (default 300), <code>asset_manifest</code></td><td>Does not support <code>style</code> or <code>callback_url</code></td></tr>
<tr><td><code>/storyboard/batch</code></td><td><code>scripts</code>, <code>config</code>, <code>batch_id</code>, <code>language</code>, <code>asset_manifests</code></td><td><code>scripts</code> takes 1–50 entries</td></tr>
<tr><td><code>/storyboard/batch/sync</code></td><td>Same as async batch</td><td>More than 20 entries returns 400</td></tr>
</tbody>
</table>
<p>The structure of <code>asset_manifest</code> matches the SDK; for batch endpoints <code>asset_manifests</code> must have the same length as <code>scripts</code>, and any individual entry may be <code>null</code>. Async endpoints return <code>status=&quot;pending&quot;</code> and <code>task_id</code>; batch endpoints additionally return <code>batch_id</code>.</p>

```bash
curl -X POST http://localhost:8000/api/v1/storyboard \
  -H "Content-Type: application/json" \
  -d &#x27;{
    "script": "现代办公室，小李正在写代码，突然接到电话。",
    "language": "zh",
    "script_id": "demo-001",
    "asset_manifest": {
      "bindings": [{"asset_id": "char_001", "asset_ref": "oss://bucket/char_001.png"}]
    }
  }&#x27;

curl http://localhost:8000/api/v1/status/TSK2026xxxx
curl http://localhost:8000/api/v1/result/TSK2026xxxx
```

```json
{"task_id":"TSK2026xxxx","script_id":"demo-001","status":"pending","success":true,"message":"任务已提交，请使用任务ID查询状态"}
```

<p><code>success=true</code> in the submit response only means the task entered the queue, not that storyboard generation succeeded; the final status is determined by <code>status</code> from the query endpoint. <code>/tasks</code> currently returns only a pagination skeleton, so task details should be obtained through <code>/status/{task_id}</code> or <code>/pending-tasks</code>. <code>/result/{task_id}</code> still returns 200 while the task is unfinished, and <code>message</code> indicates the current status. The <code>data</code> in the result is isomorphic to the SDK's <code>PenshotResult.data</code>.</p>

<h3>Error responses</h3>
<table>
<thead>
<tr><th>HTTP status</th><th>Trigger</th><th>Response highlights</th></tr>
</thead>
<tbody>
<tr><td><code>400</code></td><td>Parameter validation failure, synchronous task failure, cancelling an already finished task, batch limit exceeded, or manifest length mismatch</td><td><code>error</code> holds the specific reason</td></tr>
<tr><td><code>404</code></td><td>Task or batch task does not exist</td><td><code>error</code> includes the task ID</td></tr>
<tr><td><code>500</code></td><td>Uncaught exception</td><td><code>error</code> is always <code>Internal server error</code></td></tr>
</tbody>
</table>

```json
{"error": "任务不存在: TSKxxx", "status_code": 404, "path": "/api/v1/result/TSKxxx"}

{"error": "Internal server error", "detail": "...", "path": "/api/v1/storyboard"}
```

<table>
<thead>
<tr><th>Symptom</th><th>Cause and handling</th></tr>
</thead>
<tbody>
<tr><td>Using <code>await</code> on the submit method raises <code>TypeError</code></td><td><code>breakdown_script_async</code> is a regular function; remove <code>await</code></td></tr>
<tr><td>Passing a <code>task_id</code> argument raises an error</td><td>The submit argument is named <code>script_id</code>; use the returned value for the real task ID</td></tr>
<tr><td>Polling never ends</td><td>The condition was written as <code>completed</code>; check terminal states such as <code>success</code></td></tr>
<tr><td><code>wait_for_result</code> returns <code>None</code></td><td>The wait timed out; check <code>wait_timeout</code> against the input <code>timeout</code></td></tr>
<tr><td>A task cannot be found right after submission in multi-process mode</td><td>Redis is not configured, so submit and query hit different processes</td></tr>
<tr><td>A batch request returns 400</td><td>Synchronous batch exceeds 20 entries, or the length of <code>asset_manifests</code> does not match <code>scripts</code></td></tr>
<tr><td><code>route_plan</code> is <code>null</code></td><td>Routing is disabled or the routing stage failed; check <code>routing.enabled</code> in <code>settings.yaml</code> and the logs</td></tr>
</tbody>
</table>

<h2>MCP Server</h2>
<p>The MCP Server wraps the SDK into 7 tools: submit, query status, get result, cancel, list, queue status and statistics. It supports both stdio and HTTP transports for clients such as Claude Desktop and Cursor. For startup arguments, tool contracts, JSON-RPC interaction and client configuration, see <a href="/docs/integrations/mcp">MCP Server</a>.</p>
<p>REST and MCP are parallel protocol entry points and do not need to be enabled together. If the service is already exposed over HTTP, MCP only adds tool descriptions for LLM clients and does not change the task execution chain.</p>

<h2>LangGraph and A2A</h2>
<p><code>examples/workflow/01_langgraph_integration.py</code> and <code>examples/integrations/a2a_integration.py</code> are example-layer code, not built-in product capabilities, and carry no compatibility commitment under the SDK contract. For a complete asset fill-back example, see <code>examples/sdk/08_asset_handoff.py</code>.</p>
<p>The LangGraph example splits the call into a submit node and a wait node: the submit node is a synchronous function that obtains <code>task_id</code> directly, and the wait node uses <code>await wait_for_result_async()</code>. The polling variant sets a cap of 60 iterations to avoid infinite loops when no API key is configured or an upstream hangs.</p>

```python
def submit_node(state):
    task_id = agent.breakdown_script_async(script_text=state.script, script_id=state.script_id)
    return {"task_id": task_id}

async def wait_node(state):
    result = await agent.wait_for_result_async(state.task_id, timeout=900.0)
    return {"result": result}
```

<p>The A2A example demonstrates a wrapping approach, not an A2A protocol implementation. It passes the A2A-layer task ID as <code>script_id</code> and stores the backend <code>task_id</code> separately for polling, avoiding a mix-up between the two ID schemes. The example also contains <code>round_robin</code> and <code>least_loaded</code> dispatch strategies that you can adapt as needed.</p>

<h2>ShotConfig configuration</h2>
<p><code>ShotConfig</code> carries workflow parameters, not model connection information. LLM and embedding model URLs, keys and model names are injected through <code>PENSHOT_LLM__*</code> and <code>PENSHOT_EMBED__*</code> into the nested <code>llm</code> and <code>embed</code> objects inherited from <code>AIConfig</code>.</p>
<table>
<thead>
<tr><th>Field</th><th>Default</th><th>Description</th></tr>
</thead>
<tbody>
<tr><td><code>enable_llm</code></td><td><code>True</code></td><td>When disabled, rule-based parsing and splitting are used</td></tr>
<tr><td><code>max_total_loops</code></td><td><code>20</code></td><td>Maximum total workflow loop count; the global runtime limit is twice this value</td></tr>
<tr><td><code>max_shot_duration</code> / <code>min_shot_duration</code> / <code>default_shot_duration</code></td><td><code>60.0</code> / <code>1.0</code> / <code>3.0</code></td><td>Shot duration upper bound, lower bound and default, in seconds</td></tr>
<tr><td><code>llm_confidence</code></td><td><code>0.6</code></td><td>Confidence below this value triggers rule-based correction</td></tr>
<tr><td><code>duration_split_threshold</code></td><td><code>5.5</code></td><td>Fragments longer than this many seconds are split again</td></tr>
<tr><td><code>max_fragment_duration</code> / <code>min_fragment_duration</code></td><td><code>5.0</code> / <code>1.0</code></td><td>Duration range for split fragments</td></tr>
<tr><td><code>video_model</code> / <code>audio_model</code></td><td><code>runway_gen2</code> / <code>XTTSv2</code></td><td>Generation model identifiers written into prompts; the actual routing target is decided by <code>settings.yaml</code></td></tr>
<tr><td><code>max_prompt_length</code> / <code>min_prompt_length</code></td><td><code>200</code> / <code>20</code></td><td>Upper and lower bounds on prompt word count</td></tr>
<tr><td><code>human_intervention_mode</code></td><td><code>interactive</code></td><td><code>auto</code> / <code>interactive</code> / <code>callback</code></td></tr>
<tr><td><code>human_intervention_timeout</code></td><td><code>300</code></td><td>How long to wait for human intervention, in seconds</td></tr>
<tr><td><code>workflow_timeout</code></td><td><code>1800</code></td><td>Fallback timeout when the input does not set <code>timeout</code></td></tr>
<tr><td><code>checkpoint_mode</code></td><td><code>auto</code></td><td><code>auto</code> / <code>memory</code> / <code>sqlite</code> take effect; <code>postgres</code> exists only as a field with no backend implementation</td></tr>
<tr><td><code>max_checkpoints_per_script</code></td><td><code>10</code></td><td>Number of checkpoints kept per script</td></tr>
</tbody>
</table>
<p><code>AIConfig</code> also provides two cinematic knowledge switches, <code>cinematic_knowledge</code> and <code>pacing_principles</code>, both enabled by default, plus <code>enable_llm_cache</code> (cache TTL 300 seconds), which is disabled by default. Construction validates the duration and length ranges, and a <code>max</code> that is not greater than <code>min</code> raises <code>ValueError</code> immediately.</p>
<p>When deploying, set <code>max_concurrent</code> and <code>queue_size</code> according to the LLM provider's rate limits, and adjust them at runtime with <code>set_max_concurrent()</code>; the synchronous wait value should be smaller than the input <code>timeout</code>. Multiple workers or multiple container replicas must configure Redis, otherwise task records only exist in a single process. Checkpoints are currently write-only traces and do not support resuming from a checkpoint; see <a href="/docs/core-design/checkpoint">Checkpoints and Recovery</a> for details.</p>

<h2>Integration checklist</h2>
<ol>
<li>Start the service via <code>create_penshot_agent()</code> or REST, and confirm that <code>/api/v1/health</code> returns <code>healthy</code>.</li>
<li>Use <code>success</code>, <code>failed</code> and <code>cancelled</code> as polling conditions; never write <code>completed</code>.</li>
<li>Treat a <code>None</code> synchronous wait as a timeout, and reserve input <code>timeout</code> budget for async tasks.</li>
<li>Configure Redis for multi-process or multi-replica container deployments, so that submit and query see the same task records.</li>
<li>Read results consistently through <code>result.data[&quot;instructions&quot;]</code>, and check <code>data[&quot;warnings&quot;]</code> and <code>metadata.quality_gate</code>.</li>
<li>When you need a fixed character appearance, first take <code>asset_plan</code> to generate assets, then fill them back with <code>asset_manifest</code>; for batch scenarios use <code>asset_manifests</code> aligned by index.</li>
<li>Submit long scripts in chapter-sized batches and reuse <code>script_id</code> to correlate the same script; recovery semantics follow the current checkpoint implementation.</li>
</ol>
<p>Interfaces and defaults follow the current source; for workflow internals see the <a href="/docs/core-design/dev-guide">Developer Guide</a>, for checkpoints and recovery see <a href="/docs/core-design/checkpoint">Checkpoints and Recovery</a>, and for release history refer to the <a href="https://github.com/neopen/story-shot-agent">GitHub repository</a>.</p>
