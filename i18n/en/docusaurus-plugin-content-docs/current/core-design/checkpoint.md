---
title: "Checkpoints and Recovery"
sidebar_label: "Checkpoints and Recovery"
description: "PenShot's LangGraph checkpoint mechanism, memory and SQLite modes, task recovery flow, and the known boundaries of resume from checkpoint in the current version."
keywords: ["checkpoint","resume from checkpoint","LangGraph checkpoint","SQLite","task recovery","persistence","state machine"]
---

<p>PenShot uses LangGraph checkpoints to persist workflow state: after each super-step, a complete state snapshot is written to the saver, and the same task hits its historical timeline through a stable <code>thread_id</code>. If the most recent snapshot still has unexecuted nodes when the task starts, execution resumes from the checkpoint with <code>None</code> as input.</p>
<blockquote>
<p><strong>Fact boundaries</strong>: this page describes the actual wiring of <code>WorkflowCheckpointer</code> (<code>workflow_checkpointer.py</code>) and <code>MultiAgentPipeline</code>, corresponding to the v0.4.9 source code. Checkpoints store process state and cannot replace business result archives; sharing the same SQLite file across replicas is still unsafe.</p>
</blockquote>
<h2>Capability Boundaries</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Capability</th>
<th style="text-align:left">Current Status</th>
<th style="text-align:left">Notes</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">State writing</td>
<td style="text-align:left">Implemented</td>
<td style="text-align:left">The saver is wired into <code>compile(checkpointer=saver)</code> and persists per super-step</td>
</tr>
<tr>
<td style="text-align:left">State query</td>
<td style="text-align:left">Implemented</td>
<td style="text-align:left">At startup, <code>get_state()</code> determines whether the most recent snapshot still has unexecuted <code>next</code> nodes</td>
</tr>
<tr>
<td style="text-align:left">Resume from checkpoint</td>
<td style="text-align:left">Implemented</td>
<td style="text-align:left"><code>thread_id</code> is fixed to <code>{script_id}_{task_id}</code>; when an unfinished snapshot exists, execution resumes with <code>None</code></td>
</tr>
<tr>
<td style="text-align:left">Task migration</td>
<td style="text-align:left">Not implemented</td>
<td style="text-align:left">Single-machine SQLite, no distributed storage backend</td>
</tr>
<tr>
<td style="text-align:left">Old checkpoint cleanup</td>
<td style="text-align:left">Wired</td>
<td style="text-align:left">Cleanup runs at task finalization according to <code>max_checkpoints_per_script</code>, skipping files still held by the factory</td>
</tr>
<tr>
<td style="text-align:left">Connection release</td>
<td style="text-align:left">Implemented</td>
<td style="text-align:left"><code>close()</code> is a synchronous method; the pipeline <code>close()</code> and the application shutdown hook call <code>release</code> / <code>close_all</code></td>
</tr>
</tbody>
</table>
<h2>Write Mechanism</h2>
<p>LangGraph's <code>BaseCheckpointSaver</code> defines the save and read interfaces. The workflow writes one snapshot at each super-step boundary: synchronous execution uses <code>put</code> / <code>get_tuple</code>, while asynchronous execution uses <code>aput</code> / <code>aget_tuple</code>. Snapshots save process state rather than result state, which is what makes backtracking and resumption possible.</p>

<div class="mermaid">sequenceDiagram
    participant User as User
    participant Workflow as LangGraph Workflow
    participant Saver as CheckpointSaver
    participant Storage as Storage Backend
    User-&gt;&gt;Workflow: Start task (thread_id)
    Workflow-&gt;&gt;Saver: Check for historical checkpoints
    Saver-&gt;&gt;Storage: Query the state for thread_id
    alt Checkpoint exists
        Storage--&gt;&gt;Saver: Return saved state
        Saver--&gt;&gt;Workflow: Restore state
        Workflow--&gt;&gt;User: Continue from checkpoint
    else No checkpoint
        Workflow-&gt;&gt;Workflow: Execute from the beginning
    end
    loop After each node executes
        Workflow-&gt;&gt;Saver: Save state snapshot
        Saver-&gt;&gt;Storage: Persist to storage
    end
    Workflow--&gt;&gt;User: Task complete</div>

<p>The diagram above is LangGraph's full read/write path. PenShot has wired up both the write loop and “query history → restore state”: repeated execution of the same task reuses the most recent timeline; if the previous round already finished normally, execution starts from the new input.</p>
<p>A checkpoint record uses <code>(thread_id, checkpoint_ns, checkpoint_id)</code> as its composite primary key. <code>checkpoint_ns</code> is the subgraph namespace, which is an empty string for the top-level graph; <code>checkpoint_id</code> increases in execution order. The same <code>thread_id</code> corresponds to one complete timeline, and changing <code>thread_id</code> produces a new timeline.</p>
<h2>Storage Modes and Degradation</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Mode</th>
<th style="text-align:left">Backend</th>
<th style="text-align:left">Persistence</th>
<th style="text-align:left">Use Case</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>memory</code></td>
<td style="text-align:left"><code>MemorySaver</code> (process memory)</td>
<td style="text-align:left">Lost when the process exits</td>
<td style="text-align:left">Local development, unit testing</td>
</tr>
<tr>
<td style="text-align:left"><code>sqlite</code></td>
<td style="text-align:left"><code>SqliteSaver</code> (single file)</td>
<td style="text-align:left">Persists across processes</td>
<td style="text-align:left">Single-machine deployments, sequential tasks</td>
</tr>
</tbody>
</table>
<p><code>auto</code> mode (the default) determines writability by “creating a <code>.write_test</code> file in the target directory and then deleting it”: if writable it selects SQLite, otherwise it falls back to memory. There are two degradation paths: <code>langgraph-checkpoint-sqlite</code> missing at import time, or the directory not writable at runtime. Both paths only write a <code>warning</code> log, and the task still succeeds.</p>

<div class="mermaid">flowchart TB
    subgraph ActualArchitecture["PenShot Actual Checkpoint Architecture"]
        direction TB
        subgraph WorkflowLayer["Workflow Layer"]
            WF[LangGraph Workflow]
            WF --&gt;|invoke synchronous call| N1[Node 1] --&gt; N2[Node 2] --&gt; N3[Node 3]
        end
        subgraph CheckpointLayer["Checkpoint Layer"]
            CP[WorkflowCheckpointer]
            CP --&gt;|get_saver| MS[MemorySaver]
            CP --&gt;|get_saver| SS[SqliteSaver]
        end
        subgraph StorageLayer["Storage Layer"]
            RAM[Process Memory]
            DB[(SQLite .db file)]
        end
        MS --&gt; RAM
        SS --&gt; DB
    end</div>

<p>After the SQLite connection is established, <code>PRAGMA journal_mode=WAL</code> and <code>PRAGMA synchronous=NORMAL</code> are executed. WAL improves single-file read/write concurrency but does not change what <code>SqliteSaver</code> is: lightweight, synchronous, aimed at small-scale scenarios, and not designed to scale with multithreading.</p>
<h2>Files and Table Structure</h2>
<p>One database file per task, with directories isolated by script; the isolation relies on path construction rather than database fields.</p>

```text
data/checkpoints/
├── script_001/
│   ├── task_001.db
│   └── task_002.db
└── script_002/
    └── task_003.db
```

<p><code>SqliteSaver.setup()</code> creates only two tables: <code>checkpoints</code> stores state snapshots, and <code>writes</code> stores channel intermediate data (pending writes). State and metadata are serialized as BLOBs, and the tables contain no business columns such as <code>script_id</code> / <code>task_id</code>.</p>

```sql
CREATE TABLE IF NOT EXISTS checkpoints (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL DEFAULT &#x27;&#x27;,
    checkpoint_id TEXT NOT NULL,
    parent_checkpoint_id TEXT,
    type TEXT,
    checkpoint BLOB,
    metadata BLOB,
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
);
CREATE TABLE IF NOT EXISTS writes (
    thread_id TEXT NOT NULL,
    checkpoint_ns TEXT NOT NULL DEFAULT &#x27;&#x27;,
    checkpoint_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    idx INTEGER NOT NULL,
    channel TEXT NOT NULL,
    type TEXT,
    value BLOB,
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
);
```


<div class="mermaid">flowchart TB
    subgraph SQLiteMode["SqliteSaver Mode"]
        direction TB
        Worker[PenShot Worker] --&gt; Conn[SQLite Connection&lt;br/&gt;check_same_thread=False]
        Conn --&gt; DB[(task_xxx.db)]
        subgraph Storage["Table Structure (built into LangGraph)"]
            T1[(checkpoints table&lt;br/&gt;thread_id, checkpoint_ns, checkpoint_id&lt;br/&gt;State snapshots and metadata BLOB)]
            T2[(writes table&lt;br/&gt;thread_id, checkpoint_id, task_id&lt;br/&gt;Intermediate data value BLOB)]
        end
        DB --&gt; Storage
    end</div>

<h2>Snapshot Content and Observation</h2>
<p>A <code>checkpoints</code> record contains the channel values after execution, the parent checkpoint ID, the serialization type, and metadata; <code>writes</code> holds pending writes not yet merged into channels, used to replay node outputs already completed within the same super-step. Both are serialized by LangGraph, and business code should not parse the BLOBs directly.</p>
<p>Observation is based on the database. Running <code>SELECT thread_id, COUNT(*) FROM checkpoints GROUP BY thread_id;</code> confirms the number of timelines for the same task; running <code>SELECT COUNT(*) FROM checkpoints;</code> confirms whether writes actually occurred. Repeated runs of the same <code>task_id</code> should hit the same <code>thread_id</code>; if the timeline keeps growing with each run, the task identifier is being reassigned.</p>
<p>Checkpoints do not store the raw LLM requests and responses. To reproduce prompts, combine business logs, template versions, and the input script; disk usage grows linearly with the number of tasks and super-steps, and a long script produces many snapshots in a single task.</p>
<h2>WorkflowCheckpointer</h2>
<p>The facade class encapsulates mode selection, storage paths, and connection management, exposing a saver and the runtime configuration.</p>

<div class="mermaid">flowchart TB
    subgraph CheckpointerDesign["WorkflowCheckpointer Actual Design"]
        direction TB
        subgraph PublicAPI["Public Interface"]
            get_saver[get_saver Get Native Saver]
            get_config[get_config Get Runtime Config]
            cleanup[cleanup_old_checkpoints Clean Up Old Files]
            get_stats[get_stats Get Statistics]
            close[close Close Resources]
        end
        subgraph Internal["Internal Components"]
            mode_detect[_determine_mode Automatic Mode Detection]
            storage_setup[_setup_storage Storage Path Management]
        end
        subgraph StorageModes["Supported Storage Modes"]
            memory[MemorySaver&lt;br/&gt;Development &amp; Testing / Degradation Fallback]
            sqlite[SqliteSaver&lt;br/&gt;Single-machine Persistence]
        end
        PublicAPI --&gt; Internal
        Internal --&gt; StorageModes
    end</div>

<table>
<thead>
<tr>
<th style="text-align:left">Interface</th>
<th style="text-align:left">Behavior</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>get_saver()</code></td>
<td style="text-align:left">Returns a <code>SqliteSaver</code> or <code>MemorySaver</code> instance for <code>graph.compile()</code></td>
</tr>
<tr>
<td style="text-align:left"><code>get_config()</code></td>
<td style="text-align:left">Returns the stable configuration <code>{"configurable": {"thread_id": "{script_id}_{task_id}"}}</code></td>
</tr>
<tr>
<td style="text-align:left"><code>get_stats()</code></td>
<td style="text-align:left">Returns information such as mode, path, and file size</td>
</tr>
<tr>
<td style="text-align:left"><code>cleanup_old_checkpoints(keep_count=10)</code></td>
<td style="text-align:left">Keeps the most recent N <code>task_*.db</code> files by modification time, skipping the current instance's file</td>
</tr>
<tr>
<td style="text-align:left"><code>close()</code></td>
<td style="text-align:left">Synchronously closes the SQLite connection and nulls out the saver</td>
</tr>
</tbody>
</table>
<p><code>CheckpointerFactory</code> reuses instances keyed by <code>{script_id}_{task_id}</code> under a <code>threading.RLock</code>, avoiding duplicate SQLite connections. The pipeline <code>close()</code> calls <code>release_checkpointer</code>; the application shutdown hook calls <code>close_all_checkpointers()</code>, so connections are released properly.</p>
<h2>Call Chain and Resume Decision</h2>

```text
# workflow_pipeline.py —— 初始化时创建管理器
self.checkpointer = create_checkpointer(self.script_id, self.task_id, config)

# workflow_pipeline.py —— 构建图时把 saver 交给 LangGraph
saver = self.checkpointer.get_saver()
compiled_graph = orchestrator.graph.compile(checkpointer=saver)

# workflow_pipeline.py —— 执行时使用稳定标识
workflow_config = self.checkpointer.get_config()
resume = self._has_resumable_state(workflow_config)
final_result = await self._enhanced_workflow_execution(
    initial_state, workflow_config, resume
)
```

<p>All three places use the stable identifier <code>{script_id}_{task_id}</code> from <code>get_config()</code>. Whether to resume is decided by <code>_has_resumable_state()</code>: it reads the most recent snapshot, and only when <code>snapshot.next</code> is non-empty (nodes still awaiting execution) does it resume with <code>None</code> as input; when the previous round already completed or no snapshot exists, it executes from scratch with the new input.</p>
<table>
<thead>
<tr>
<th style="text-align:left">Step</th>
<th style="text-align:left">Design Intent</th>
<th style="text-align:left">Current Implementation</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Writing</td>
<td style="text-align:left">Persist a snapshot at each super-step</td>
<td style="text-align:left">Actually performed</td>
</tr>
<tr>
<td style="text-align:left">Identifier</td>
<td style="text-align:left">Fixed <code>thread_id</code> for the same task</td>
<td style="text-align:left"><code>{script_id}_{task_id}</code></td>
</tr>
<tr>
<td style="text-align:left">Reading</td>
<td style="text-align:left">Query history by <code>thread_id</code> and restore</td>
<td style="text-align:left"><code>get_state()</code> at startup decides whether to resume</td>
</tr>
<tr>
<td style="text-align:left">Cleanup</td>
<td style="text-align:left">Periodically delete old checkpoints</td>
<td style="text-align:left">Cleanup at task finalization by retention count, skipping active files</td>
</tr>
<tr>
<td style="text-align:left">Release</td>
<td style="text-align:left">Close connections when the task ends</td>
<td style="text-align:left">Both the pipeline <code>close()</code> and the shutdown hook are wired</td>
</tr>
</tbody>
</table>

<div class="mermaid">flowchart LR
    subgraph WritePath["Write Path"]
        W1[Task Execution] --&gt; W2[Inject saver at compile]
        W2 --&gt; W3[Write snapshot per super-step]
        W3 --&gt; W4[(Task .db file)]
    end
    subgraph ReadPath["Resume Path"]
        R1[Task Start] --&gt; R2[get_state Query Latest Snapshot]
        R2 --&gt;|next Not Empty| R3[Resume with None]
        R2 --&gt;|No Unexecuted Nodes| R4[Execute from Scratch with New Input]
    end
    W4 --&gt; R2</div>

<p>Resuming only skips completed nodes and does not change business semantics: if the previous round stopped at human intervention or error handling, it will re-enter the corresponding branch according to the current configuration. The value of checkpoints thus extends from “post-mortem analysis” to “continuing failed tasks”, but business results should still be archived separately.</p>
<h2>Asynchronous Execution Boundaries</h2>
<p><code>ainvoke</code> calls the saver's <code>aput</code> / <code>aget_tuple</code> / <code>alist</code>, and the synchronous <code>SqliteSaver</code> throws <code>NotImplementedError</code> for all three. The project therefore switched the whole execution chain back to synchronous <code>invoke</code> and kept a commented-out <code>await workflow.ainvoke(...)</code> on the fallback path.</p>

<div class="mermaid">flowchart LR
    direction LR %% Force main canvas left-to-right
    subgraph SyncSaver["Synchronous Saver Problem"]
        direction LR %% Force subgraph 1 internal left-to-right
        A[async def run] --&gt;|ainvoke| W[Asynchronous Workflow]
        W --&gt;|Calls| S[SqliteSaver]
        S -.-&gt;|Async methods not supported| E[NotImplementedError]
    end
    subgraph AsyncSaver["Asynchronous Saver Approach"]
        direction LR %% Force subgraph 2 internal left-to-right
        A2[async def run] --&gt;|ainvoke| W2[Asynchronous Workflow]
        W2 --&gt;|Calls| AS[AsyncSqliteSaver]
        AS --&gt;|await| DB2[(SQLite)]
    end</div>

<table>
<thead>
<tr>
<th style="text-align:left">Approach</th>
<th style="text-align:left">Dependency</th>
<th style="text-align:left">Cost</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>invoke</code> + <code>SqliteSaver</code></td>
<td style="text-align:left"><code>langgraph-checkpoint-sqlite</code></td>
<td style="text-align:left">Sequential execution within the caller's thread, giving up coroutine scheduling</td>
</tr>
<tr>
<td style="text-align:left"><code>ainvoke</code> + <code>AsyncSqliteSaver</code></td>
<td style="text-align:left">Additional installation of <code>aiosqlite</code></td>
<td style="text-align:left">The whole async chain must be reworked, and connections managed with <code>async with</code></td>
</tr>
</tbody>
</table>
<p>The two chains cannot be crossed: an asynchronous workflow with a synchronous saver fails on the very first write, while a synchronous workflow with an asynchronous saver never receives the coroutine result. Which one to choose depends on whether the caller is already inside an event loop.</p>
<h2>Configuration Options</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Field</th>
<th style="text-align:left">Default</th>
<th style="text-align:left">Effective</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>checkpoint_mode</code></td>
<td style="text-align:left"><code>auto</code></td>
<td style="text-align:left">Yes</td>
</tr>
<tr>
<td style="text-align:left"><code>checkpoint_dir</code></td>
<td style="text-align:left"><code>data/checkpoints</code> (from <code>settings.get_data_paths()</code>)</td>
<td style="text-align:left">Yes</td>
</tr>
<tr>
<td style="text-align:left"><code>postgres_uri</code></td>
<td style="text-align:left"><code>None</code></td>
<td style="text-align:left">No, no consumer</td>
</tr>
<tr>
<td style="text-align:left"><code>max_checkpoints_per_script</code></td>
<td style="text-align:left"><code>10</code></td>
<td style="text-align:left">Yes, used as the retention count during task-finalization cleanup</td>
</tr>
<tr>
<td style="text-align:left"><code>checkpoint_max_connections</code></td>
<td style="text-align:left"><code>5</code></td>
<td style="text-align:left">No, no consumer</td>
</tr>
<tr>
<td style="text-align:left"><code>checkpoint_idle_timeout</code></td>
<td style="text-align:left"><code>600</code></td>
<td style="text-align:left">No, no consumer</td>
</tr>
</tbody>
</table>
<p>The comment on <code>checkpoint_mode</code> still lists <code>postgres</code>, but the enum only has <code>MEMORY</code> and <code>SQLITE</code>. When another value is passed in, <code>_determine_mode</code> falls into the <code>auto</code> branch, is handled with SQLite logic, and does not raise an error.</p>
<h2>Common Failures</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Symptom</th>
<th style="text-align:left">Cause</th>
<th style="text-align:left">Resolution</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">No new <code>.db</code> after restart</td>
<td style="text-align:left">Missing dependency or non-writable directory; silently degrades to memory</td>
<td style="text-align:left">Check startup warnings; explicitly set <code>checkpoint_mode=sqlite</code> in production</td>
</tr>
<tr>
<td style="text-align:left">Task restarts from scratch after failure</td>
<td style="text-align:left">The latest snapshot has no unexecuted <code>next</code> nodes, or the task identifier was reassigned</td>
<td style="text-align:left">Retry with the same <code>task_id</code>; check whether <code>get_state()</code> returns pending nodes</td>
</tr>
<tr>
<td style="text-align:left">The directory keeps growing</td>
<td style="text-align:left">Cleanup keeps only the most recent N task files; earlier history is not aggregated automatically</td>
<td style="text-align:left">Adjust retention via <code>max_checkpoints_per_script</code>; archive or back up separately</td>
</tr>
<tr>
<td style="text-align:left"><code>ainvoke</code> throws <code>NotImplementedError</code></td>
<td style="text-align:left">The synchronous <code>SqliteSaver</code> does not support async methods</td>
<td style="text-align:left">Switch to <code>AsyncSqliteSaver</code> and install <code>aiosqlite</code>; do not mix the two</td>
</tr>
<tr>
<td style="text-align:left"><code>coroutine was never awaited</code></td>
<td style="text-align:left">A synchronous <code>__exit__</code> calls the async <code>close()</code></td>
<td style="text-align:left">Use a synchronous <code>close()</code>, or <code>await close()</code> in the shutdown hook</td>
</tr>
</tbody>
</table>
<h2>Remaining Boundaries</h2>
<ol>
<li>Resumption depends on the most recent snapshot. If the last super-step before a failure already cleared <code>next</code>, the task executes from scratch with the new input; when strict idempotency is required, result validation should still be done in the business layer.</li>
<li>Cleanup truncates only by the number of task files, not by business time or script status; cross-script retention policies must be handled by upper-layer operations.</li>
<li>SQLite remains a single-machine backend. Multiple replicas sharing the same path contend for write locks and cannot be used as distributed checkpoints.</li>
</ol>
<p>The longer-term direction is to switch to <code>AsyncSqliteSaver</code> to support async chains, or to introduce Postgres / Redis backends for multi-machine sharing; these belong to future versions, not current capabilities.</p>
<h2>Pre-launch Checklist</h2>
<ul>
<li>No “dependency not installed” or “SQLite unavailable” warnings appear in the startup log.</li>
<li><code>data/checkpoints</code> exists and is writable; when deploying in containers, mount a persistent volume so it is not lost when the image is rebuilt.</li>
<li>After a task finishes, the <code>.db</code> opens and the <code>checkpoints</code> record count is greater than 0.</li>
<li><code>checkpoint_mode</code> is set explicitly, preventing <code>auto</code> from silently degrading to memory mode in a read-only environment.</li>
<li>Interrupt and retry once manually with the same <code>task_id</code>, confirming the log shows “continuing from the latest snapshot” and that completed stages are not executed again.</li>
</ul>
<p>Checkpoints solve “resuming process state”; idempotency, deduplication, and archiving of business results still need to be handled by the upper-layer task system.</p>
