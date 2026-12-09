---
title: "MCP Server"
sidebar_label: "MCP Server"
description: "The seven tool contracts of the PenShot MCP Server, the breakdown_script parameter schema, stdio/HTTP dual transport, the JSON-RPC interaction flow, and Claude Desktop and Cursor client configuration."
keywords: ["MCP Server","Model Context Protocol","Claude Desktop","Cursor","stdio","HTTP","seven tools","asset_manifest","agent tools"]
---

<p>MCP (Model Context Protocol) is an open protocol for connecting large-model clients with external tools. PenShot provides both stdio and HTTP MCP services that expose screenplay-to-storyboard capabilities as seven tools; clients call them in the order "submit task, poll status, get result".</p>

<h2>Architecture</h2>
<p>Both services share the <code>PenshotFunction</code> and task pool implementation, and the seven tools have identical names and purposes; parameter descriptions and some returned fields differ, as detailed in the transport sections. The stdio service runs a hand-written JSON-RPC loop in <code>mcp_server.py</code>, while the HTTP service exposes <code>/tools/*</code> routes on FastAPI in <code>mcp_http_server.py</code>.</p>

<div class="mermaid">flowchart LR
    C1["Claude Desktop / Cursor"] --&gt;|"stdio JSON-RPC"| S1["mcp_server.py"]
    C2["HTTP client"] --&gt;|"POST /tools/*"| S2["mcp_http_server.py"]
    S1 --&gt; A["PenshotFunction"]
    S2 --&gt; A
    A --&gt; T["TaskFactory task pool"]
    T --&gt; W["Storyboard workflow"]
    W --&gt; R["data.instructions"]</div>

<p>A complete call has three phases: handshake, list tools and call a tool. <code>initialize</code> negotiates the protocol version, <code>tools/list</code> returns the tool definitions, and <code>tools/call</code> executes a specific tool; the execution result is serialized uniformly into <code>content[0].text</code>.</p>

<div class="mermaid">sequenceDiagram
    participant C as MCP client
    participant S as MCP Server
    participant A as PenshotFunction
    participant T as Task pool
    C-&gt;&gt;S: initialize
    S--&gt;&gt;C: protocolVersion 0.1.0
    C-&gt;&gt;S: tools/list
    S--&gt;&gt;C: seven tool definitions
    C-&gt;&gt;S: tools/call breakdown_script
    S-&gt;&gt;A: breakdown_script_async()
    A-&gt;&gt;T: submit task
    T--&gt;&gt;A: task_id
    A--&gt;&gt;S: task_id
    S--&gt;&gt;C: content[0].text
    loop polling
        C-&gt;&gt;S: tools/call get_task_status
        S--&gt;&gt;C: status / progress
    end
    C-&gt;&gt;S: tools/call get_task_result
    S--&gt;&gt;C: data.instructions</div>

<p>In stdio mode each client launches its own Python process, so the task pool, concurrency counters and results exist only inside that process; the process ends when the client exits, and unfinished tasks disappear with it. HTTP mode maintains a global agent inside one process, and multiple clients share the same task pool. In memory mode tasks live as long as the process; with Redis enabled they are kept for 24 hours by default, after which queries return <code>not_found</code>. When you need recovery across restarts or cross-process sharing, configure Redis and switch to the REST service.</p>

<h2>The seven tools</h2>
<table>
<thead>
<tr><th>Tool</th><th>Parameters</th><th>Returns</th></tr>
</thead>
<tbody>
<tr><td><code>breakdown_script</code></td><td><code>script</code> required; <code>language</code> defaults to <code>zh</code>; <code>wait</code> defaults to <code>false</code>; <code>timeout</code> defaults to 300 seconds; <code>asset_manifest</code> optional (stdio only)</td><td>Asynchronously returns <code>task_id</code>, <code>status=pending</code> and a hint message; synchronously returns the task result</td></tr>
<tr><td><code>get_task_status</code></td><td><code>task_id</code></td><td><code>status</code>, <code>progress</code>, <code>current_stage</code>, <code>stage_name</code>, <code>stages_progress</code></td></tr>
<tr><td><code>get_task_result</code></td><td><code>task_id</code></td><td><code>task_id</code>, <code>success</code>, <code>status</code>, <code>data</code>, <code>error</code>, <code>processing_time_ms</code></td></tr>
<tr><td><code>cancel_task</code></td><td><code>task_id</code></td><td><code>{task_id, cancelled}</code></td></tr>
<tr><td><code>list_tasks</code></td><td><code>limit</code> defaults to 20; the HTTP version also supports <code>status_filter</code></td><td><code>total</code>, <code>limit</code>, <code>tasks</code>; each task item carries status, stage and progress</td></tr>
<tr><td><code>get_queue_status</code></td><td>None</td><td><code>queue_length</code>, <code>queue_waiting</code>, <code>active_tasks</code>, <code>max_concurrent</code>, <code>queue_usage_percent</code></td></tr>
<tr><td><code>get_stats</code></td><td>None</td><td>Submitted, completed, failed and cancelled counts plus a queue snapshot</td></tr>
</tbody>
</table>
<p>The stdio version of <code>breakdown_script</code> accepts five keys, of which <code>asset_manifest</code> is used to pass back asset references generated downstream; the HTTP version's request model only has <code>script</code>, <code>language</code>, <code>wait</code> and <code>timeout</code>, so use the SDK or REST when you need asset fill-back. Neither supports <code>script_id</code>, <code>style</code> or <code>priority</code> from the SDK. Async calls return a task number immediately, while sync calls wait for the complete result within <code>timeout</code>.</p>
<p><code>language</code> is resolved differently under the two transports: stdio treats only the literal <code>zh</code> as Chinese and handles every other value (including <code>中文</code> and <code>cn</code>) as English; HTTP uses <code>ShotLanguage.from_string</code>, accepts <code>zh</code>, <code>中文</code>, <code>en</code> and <code>英文</code> case-insensitively, and falls back to Chinese for unrecognized values. Do not rely on the same language string when reusing code across transports.</p>
<p>The <code>total</code> from <code>list_tasks</code> is the number of entries returned in this call, not the total number of tasks. The stdio version only reads <code>limit</code>, so passing <code>status_filter</code> has no effect; only the HTTP version offers filtering.</p>

<h2>Call examples</h2>
<p>Async submission only needs the script and the language; the returned <code>task_id</code> is used for later queries. The stdio response text is stringified JSON and must be parsed once more:</p>

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "breakdown_script",
    "arguments": {
      "script": "第一场 日 内 办公室",
      "language": "zh",
      "wait": false
    }
  }
}
```

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "content": [{
      "type": "text",
      "text": "{\"task_id\": \"TSK202603282100504595\", \"status\": \"pending\", \"message\": \"任务已提交\"}"
    }]
  }
}
```

<p>To poll, change the tool name to <code>get_task_status</code> and keep only <code>task_id</code> in the arguments. The <code>status</code> in the response is used to determine the terminal state, <code>stage_name</code> and <code>progress</code> are used for display, and <code>stages_progress</code> gives the per-stage details.</p>

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "get_task_status",
    "arguments": {"task_id": "TSK202603282100504595"}
  }
}
```

<p>When <code>status</code> is <code>success</code>, call <code>get_task_result</code>; the result sits in <code>data.instructions</code> and matches the structure used by the SDK and REST. For a synchronous call, set <code>wait</code> to <code>true</code> and provide a <code>timeout</code>; the response then contains <code>data</code> and <code>error</code> directly. On timeout it returns <code>status=timeout</code>, but the background task keeps running, so you can keep the <code>task_id</code> and switch to polling.</p>
<p><code>data.instructions</code> usually contains project information and a fragment array, plus <code>route_plan</code>, <code>asset_plan</code> and <code>asset_manifest</code>; the top level of <code>data</code> also provides <code>audit_report</code>, <code>asset_generation</code> and <code>metadata.quality_gate</code>. When you need stable fields, treat the SDK's <code>PenshotResult.data</code> as authoritative and do not treat display copy as a contract.</p>
<p>When you need a fixed character appearance, first read <code>asset_plan</code> to generate assets, then resubmit with <code>asset_manifest</code>. The stdio tool supports that parameter while the HTTP tool does not; for the full structure see the asset fill-back section of the <a href="/docs/integrations/integration">Integration Guide</a>.</p>

<h2>Task lifecycle</h2>

<div class="mermaid">flowchart LR
    A["breakdown_script"] --&gt; B["task_id"]
    B --&gt; C["get_task_status"]
    C --&gt; D{"status"}
    D --&gt;|"pending / processing"| C
    D --&gt;|"success"| E["get_task_result"]
    D --&gt;|"failed / cancelled / not_found"| F["Stop and read error"]</div>

<p>The task-level terminal states are <code>success</code>, <code>failed</code> and <code>cancelled</code>; <code>completed</code> only appears as a stage status inside <code>stages_progress</code> and must not be used to decide that a task has finished. <code>not_found</code> means the task number does not exist, which commonly happens after a process restart, when storage is not shared across processes, or when the default 24-hour retention in Redis mode has expired. Successful results sit in <code>data.instructions</code>; on failure read <code>error</code>. <code>data</code> may be empty, so do not rely on <code>success</code> alone. A synchronous call that times out returns <code>status=timeout</code>, but the background task is not terminated, so you can keep polling with <code>task_id</code>. A polling interval of 1 to 3 seconds is recommended; polling more densely only adds busy-waiting.</p>

<h2>stdio transport</h2>
<p>stdio is the standard integration method for desktop clients: the client starts a child process, writes JSON-RPC line by line to stdin and reads responses line by line from stdout. All logs go to stderr and stdout may only contain JSON; any stray print breaks the protocol stream.</p>

```bash
# 默认并发 10、队列 1000
python -m penshot.mcp_server

# 调整并发与队列
python -m penshot.mcp_server --max-concurrent 5 --queue-size 500
```

<table>
<thead>
<tr><th>JSON-RPC method</th><th>Behavior</th></tr>
</thead>
<tbody>
<tr><td><code>initialize</code></td><td>Returns <code>protocolVersion 0.1.0</code>, <code>serverInfo</code> (<code>penshot-mcp-server</code> / <code>1.0.0</code>) and <code>capabilities.tools</code></td></tr>
<tr><td><code>tools/list</code></td><td>Returns the seven tools; <code>breakdown_script</code> comes with an explicit JSON Schema while the other six have an empty-object <code>parameters</code></td></tr>
<tr><td><code>tools/call</code></td><td>Calls a tool by <code>name</code> and writes the result to <code>result.content[0].text</code></td></tr>
</tbody>
</table>
<p>The service implements only these three methods. Notifications such as <code>notifications/initialized</code> and all other methods return <code>-32601</code>; resources, prompts and subscription capabilities are not available. The parameters of <code>breakdown_script</code> can be discovered from the protocol layer, but the parameter schemas of the other six tools are empty, so clients must agree on parameter names themselves or switch to the HTTP version for debugging.</p>
<p>The protocol is framed line by line: one JSON object per line, the request <code>id</code> is echoed back unchanged, and clients match responses by <code>id</code>. The service does not force <code>initialize</code> to run first; sending <code>tools/call</code> directly also works, although standard clients still perform the handshake first. When stdin closes the loop exits and the process ends; for a long-running setup, the client or a process manager must handle restarts.</p>

<h2>HTTP transport</h2>
<p>The HTTP service is meant for local debugging and listens on <code>127.0.0.1:8000</code>, the same default port as the REST service, so do not start both at once. It is not the MCP-standard SSE or Streamable HTTP transport but a FastAPI REST wrapper, so MCP protocol clients cannot connect to it directly; only plain HTTP requests work.</p>

```bash
python -m penshot.mcp_http_server
```

<table>
<thead>
<tr><th>Method</th><th>Endpoint</th><th>Description</th></tr>
</thead>
<tbody>
<tr><td>GET</td><td><code>/</code></td><td>Service name, version and endpoint list</td></tr>
<tr><td>GET</td><td><code>/tools</code></td><td>The seven tools with parameter descriptions</td></tr>
<tr><td>POST</td><td><code>/tools/breakdown_script</code></td><td>Request body is <code>script</code>, <code>language</code>, <code>wait</code>, <code>timeout</code>; no <code>asset_manifest</code></td></tr>
<tr><td>POST</td><td><code>/tools/get_task_status</code></td><td>Query status; returns 404 if the task does not exist</td></tr>
<tr><td>POST</td><td><code>/tools/get_task_result</code></td><td>Get result; returns 404 if the task does not exist</td></tr>
<tr><td>POST</td><td><code>/tools/cancel_task</code></td><td>Cancel a task; returns <code>cancelled</code></td></tr>
<tr><td>POST</td><td><code>/tools/list_tasks</code></td><td>Supports <code>status_filter</code> and <code>limit</code></td></tr>
<tr><td>GET</td><td><code>/tools/queue_status</code></td><td>Queue status</td></tr>
<tr><td>GET</td><td><code>/tools/stats</code></td><td>Statistics</td></tr>
</tbody>
</table>
<p>The parameter descriptions from <code>GET /tools</code> are a flat <code>name -&gt; 描述</code> mapping, not a standard JSON Schema. When a task does not exist, the status and result endpoints return 404; internal exceptions in <code>breakdown_script</code> are all converted to 500. The <code>status_filter</code> enum of <code>list_tasks</code> includes <code>completed</code>, but that value does not exist among task statuses; to filter for success use <code>success</code>. CORS is fully open by default and is intended for local use only.</p>

```bash
curl -s http://127.0.0.1:8000/tools

curl -s -X POST http://127.0.0.1:8000/tools/breakdown_script \
  -H "Content-Type: application/json" \
  -d '{"script":"第一场 日 内 办公室","language":"zh","wait":false}'
```

<p>The HTTP version returns plain JSON without a <code>content[0].text</code> wrapper; the async response carries <code>success=true</code>, which only means the request was accepted and not that the storyboard is complete, so progress should still be judged by <code>status</code>.</p>

<div class="mermaid">flowchart TB
    A["Use case"] --&gt; B{"Desktop client?"}
    B --&gt;|"Yes"| C["stdio&lt;br/&gt;python -m penshot.mcp_server"]
    B --&gt;|"No"| D["Local HTTP debugging&lt;br/&gt;python -m penshot.mcp_http_server"]
    C --&gt; E["Empty parameter schemas&lt;br/&gt;three JSON-RPC methods"]
    D --&gt; F["Parameter description mapping&lt;br/&gt;FastAPI /tools/*"]</div>

<h2>Service configuration</h2>
<p>Both services create a <code>PenshotFunction</code> at startup. For stdio, <code>--max-concurrent</code> and <code>--queue-size</code> control concurrency and queueing, defaulting to 10 and 1000; HTTP uses the defaults of <code>create_penshot_agent()</code>. Model configuration is read from environment variables or <code>.env</code>, and at least the two groups of keys for the LLM and the embedding model are required.</p>

```ini
PENSHOT_LLM__DEFAULT__BASE_URL=https://api.openai.com/v1
PENSHOT_LLM__DEFAULT__API_KEY=sk-xxxxxxxx
PENSHOT_LLM__DEFAULT__MODEL_NAME=gpt-4o

PENSHOT_EMBED__DEFAULT__BASE_URL=https://api.openai.com/v1
PENSHOT_EMBED__DEFAULT__API_KEY=sk-xxxxxxxx
PENSHOT_EMBED__DEFAULT__MODEL_NAME=text-embedding-v4
PENSHOT_EMBED__DEFAULT__DIMENSIONS=1536
```

<p>Multi-process deployments need Redis to share task state, otherwise a task created in one process returns <code>not_found</code> in another; a single process can omit it. When the queue is full, submissions are rejected and tasks may stay in <code>pending</code> with the error written only to the logs; monitor <code>queue_usage_percent</code>, or increase <code>--queue-size</code> and restart.</p>
<p>Configuration is merged from system environment variables and <code>.env</code>, and <code>.env</code> is looked up in the current working directory, parent directories and the user configuration directory. Fields such as model provider, timeouts and retries can all be overridden through <code>PENSHOT_LLM__DEFAULT__*</code> and <code>PENSHOT_EMBED__DEFAULT__*</code>. Redis can be configured with just <code>PENSHOT_REDIS_URL</code>, or split into <code>PENSHOT_REDIS_HOST</code>, <code>PENSHOT_REDIS_PORT</code> and <code>PENSHOT_REDIS_DB</code>.</p>

<h2>Client configuration</h2>
<p>The Claude Desktop configuration file is at <code>~/Library/Application Support/Claude/claude_desktop_config.json</code> on macOS or <code>%APPDATA%\Claude\claude_desktop_config.json</code> on Windows; Cursor uses <code>~/.cursor/mcp.json</code> or a project-level <code>.cursor/mcp.json</code>. Both use the <code>mcpServers</code> structure.</p>

```json
{
  "mcpServers": {
    "penshot": {
      "command": "/path/to/venv/bin/python",
      "args": [
        "-m", "penshot.mcp_server",
        "--max-concurrent", "10",
        "--queue-size", "1000"
      ],
      "env": {
        "PENSHOT_LLM__DEFAULT__BASE_URL": "https://api.openai.com/v1",
        "PENSHOT_LLM__DEFAULT__API_KEY": "sk-xxxxxxxx",
        "PENSHOT_LLM__DEFAULT__MODEL_NAME": "gpt-4o"
      }
    }
  }
}
```

<p>For <code>command</code>, use the absolute path of the virtual environment interpreter so the client does not fail to find <code>penshot</code> at startup. Putting keys in <code>env</code> avoids the uncertainty of the working directory; if you depend on <code>.env</code>, make sure the client's startup directory is the repository root. Restart the client after changing the configuration.</p>
<p>Cursor's project-level configuration is distributed with the repository, so before writing keys confirm that the file is ignored by version control; for team sharing, user-level configuration or system environment variables are a better fit. On Windows, replace the interpreter path in the example with <code>C:\\path\\to\\venv\\Scripts\\python.exe</code> and remember that backslashes in JSON must be written as two characters.</p>
<p>In bash or Git Bash you can verify the handshake with a one-line request:</p>

```text
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}' | python -m penshot.mcp_server
```

<p>A response with <code>protocolVersion</code> set to <code>0.1.0</code> and <code>serverInfo.name</code> set to <code>penshot-mcp-server</code> means the process and its dependencies are healthy.</p>

<h2>Errors and troubleshooting</h2>

<div class="mermaid">flowchart LR
    A["Read one input line"] --&gt; B{"JSON parsable?"}
    B --&gt;|"No"| C["Write to stderr&lt;br/&gt;no stdout response"]
    B --&gt;|"Yes"| D{"Method or tool exists?"}
    D --&gt;|"No"| E["-32601"]
    D --&gt;|"Yes"| F{"Handler raised an exception?"}
    F --&gt;|"Yes"| G["-32000 + exception message"]
    F --&gt;|"No"| H["result.content[0].text"]</div>

<table>
<thead>
<tr><th>Error code or status</th><th>Meaning</th><th>Handling</th></tr>
</thead>
<tbody>
<tr><td><code>-32000</code></td><td>The tool handler raised an exception, such as a missing <code>script</code> or <code>task_id</code></td><td>Read the stderr logs and the exception message</td></tr>
<tr><td><code>-32601</code></td><td>The method or tool does not exist; notification messages fall into this category too</td><td>Check the three methods and seven tool names</td></tr>
<tr><td>No response</td><td>The input is not valid JSON, or stdout was polluted by logs</td><td>Check stderr and third-party prints</td></tr>
<tr><td>HTTP 404</td><td>The task number does not exist</td><td>Confirm the task was created by the same process and has not expired</td></tr>
<tr><td>HTTP 422</td><td>A request body field is missing or has the wrong type</td><td>Fix it against the request model</td></tr>
<tr><td>HTTP 500</td><td>Tool execution failed; the HTTP version wraps everything as 500</td><td>Check the response <code>detail</code> and the service logs</td></tr>
</tbody>
</table>
<p>Troubleshooting order: first confirm the process starts, then confirm <code>initialize</code> responds, then check whether <code>tools/list</code> returns seven tools, and finally call <code>get_queue_status</code> on its own. When only one tool fails, it is usually a missing parameter or a failed background task; when all tools fail, check stdout pollution and the interpreter environment first.</p>
<table>
<thead>
<tr><th>Symptom</th><th>Possible cause</th><th>Handling</th></tr>
</thead>
<tbody>
<tr><td>The client cannot see the tools</td><td>Wrong interpreter path, or dependencies are not installed</td><td>Run <code>python -m penshot.mcp_server</code> with the same interpreter to verify</td></tr>
<tr><td>Parameters are not recognized</td><td>The six tools have no explicit schema, or the HTTP version does not accept <code>asset_manifest</code></td><td>Agree on parameters in the prompt, or switch to an entry point that supports the parameter</td></tr>
<tr><td>Tasks stay pending for a long time</td><td>Queue backlog or workers not consuming</td><td>Check <code>get_queue_status</code> and the service logs</td></tr>
<tr><td>Synchronous call times out</td><td>The script is long or the model is slow</td><td>Set <code>wait=false</code> and poll instead</td></tr>
<tr><td>Status checks never match</td><td><code>completed</code> is treated as a task terminal state</td><td>Use <code>success</code>, <code>failed</code> and <code>cancelled</code></td></tr>
<tr><td>Tasks cannot be found across processes</td><td>Task state is not shared</td><td>Configure Redis, or run a single fixed process</td></tr>
</tbody>
</table>

<h2>Security and deployment boundaries</h2>
<p>The stdio service runs with the permissions of the user who starts it and can read that user's environment variables and files, so only trusted clients should be connected. The HTTP service provides no authentication, TLS or rate limiting, and CORS allows all origins by default; it is only suitable for local debugging bound to <code>127.0.0.1</code>. For remote access, put it behind a reverse proxy and add identity verification.</p>
<p>With the default configuration both services keep tasks and results inside the process, and they are lost when the process exits; with Redis enabled task state is shared across processes, but it still does not archive results. If production requires auditing, retries or result archiving, implement them at the REST layer rather than relying on the MCP service.</p>

<h2>Further reading</h2>
<p>The official image starts the REST service by default; to run the stdio MCP inside a container, override the entry point: <code>docker run --rm -i --env-file .env --entrypoint python neotems/penshot:latest -m penshot.mcp_server</code>. For ports, data volumes and Compose configuration, see <a href="/docs/getting-started/docker">Docker Deployment</a>.</p>
<p>For the full SDK and REST parameters see the <a href="/docs/integrations/integration">Integration Guide</a>; for the server-side task pool and state machine see the <a href="/docs/core-design/dev-guide">Developer Guide</a> and <a href="/docs/core-design/architecture">Technical Architecture</a>; for implementation and sample code see the <a href="https://github.com/neopen/story-shot-agent">GitHub repository</a>.</p>
