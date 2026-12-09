---
title: "Technical Architecture"
sidebar_label: "Technical Architecture"
description: "PenShot's twelve registered nodes, eight business nodes, eight-state decision routing, asset plan and model routing, three-tier loop protection, and two persistent stores."
keywords: ["PenShot architecture","LangGraph","workflow orchestration","state machine","decision routing","asset plan","model routing","loop protection","task pool","checkpoint"]
---

<p>PenShot (<code>story-shot-agent</code>) is a screenplay-to-storyboard workflow built on LangGraph: the ingestion layer receives the script, the task layer queues and schedules it, and <strong>eight business nodes</strong> generate storyboard prompts, the asset plan, and model routing results in sequence, while four control nodes handle loop counting, error rollback, human intervention, and result finalization. The current version is <strong>v0.4.9</strong>.</p>

<h2>Layered Architecture</h2>
<p>The system is divided into five layers—ingestion, task, workflow, agent, and memory—each of which can degrade independently; at the output end, WorkflowOutputFixer repairs the fragment sequence and returns it as JSON.</p>


<div class="mermaid">flowchart TB
    subgraph Input[Ingestion Layer]
        PAPI[Python API&lt;br/&gt;PenshotFunction]
        RAPI[REST API&lt;br/&gt;FastAPI Router]
        MCP[MCP Server]
        CLI[CLI]
    end
    subgraph Task[Task Layer]
        TF[TaskFactory&lt;br/&gt;Task Factory]
        ATP[AsyncTaskProcessor&lt;br/&gt;Priority Queue + Concurrency Semaphore]
        TR[TaskRepository&lt;br/&gt;Redis/In-memory]
    end
    subgraph Workflow[Workflow Layer]
        MAP[MultiAgentPipeline&lt;br/&gt;LangGraph State Graph]
        PD[PipelineDecision&lt;br/&gt;Decision Function]
        CP[WorkflowCheckpointer&lt;br/&gt;SQLite/In-memory]
    end
    subgraph Agent[Agent Layer]
        AG[Eight Business Agents&lt;br/&gt;Parse/Assets/Segment/Split/Convert/Route/Audit/Guardian]
        REG[Model Capability Registry&lt;br/&gt;capability_registry]
        LLM[LLM Client&lt;br/&gt;OpenAI/Ollama/Qwen/DeepSeek]
    end
    subgraph Memory[Memory Layer]
        SM[ScriptMemory Facade]
        ST[(Short-term&lt;br/&gt;Redis/deque)]
        MT[(Mid-term&lt;br/&gt;Disk Summaries)]
        LT[(Long-term&lt;br/&gt;Chroma Vector Store)]
    end
    Input --&gt; Task
    Task --&gt; Workflow
    Workflow --&gt; Agent
    AG --&gt; REG
    Workflow --&gt; Memory
    SM --&gt; ST
    SM --&gt; MT
    SM --&gt; LT
    Workflow --&gt; Output[WorkflowOutputFixer&lt;br/&gt;Fragment Sequence Repair → JSON]</div>


<table>
<thead>
<tr>
<th style="text-align:left">Layer</th>
<th style="text-align:left">Key Components</th>
<th style="text-align:left">Responsibility</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Ingestion Layer</td>
<td style="text-align:left">PenshotFunction, FastAPI Router, MCP Server, CLI</td>
<td style="text-align:left">Receives tasks uniformly; does not orchestrate the flow</td>
</tr>
<tr>
<td style="text-align:left">Task Layer</td>
<td style="text-align:left">TaskFactory, AsyncTaskProcessor, TaskRepository</td>
<td style="text-align:left">Enqueueing, concurrent scheduling, state persistence</td>
</tr>
<tr>
<td style="text-align:left">Workflow Layer</td>
<td style="text-align:left">MultiAgentPipeline, PipelineDecision, WorkflowCheckpointer</td>
<td style="text-align:left">State graph, conditional routing, checkpoints</td>
</tr>
<tr>
<td style="text-align:left">Agent Layer</td>
<td style="text-align:left">Eight business agents, model capability registry, LLM client registry</td>
<td style="text-align:left">Content generation, asset planning, model adaptation and validation</td>
</tr>
<tr>
<td style="text-align:left">Memory Layer</td>
<td style="text-align:left">ScriptMemory, short/mid/long-term storage</td>
<td style="text-align:left">Context recall and stage summaries</td>
</tr>
</tbody>
</table>

<h3>Tech Stack</h3>
<table>
<thead>
<tr>
<th style="text-align:left">Component</th>
<th style="text-align:left">Implementation</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Agent framework</td>
<td style="text-align:left">LangGraph StateGraph + conditional edges, LangChain</td>
</tr>
<tr>
<td style="text-align:left">LLM</td>
<td style="text-align:left">OpenAI, Ollama, Qwen, DeepSeek, routed by <code>base_url</code>; defaults to <code>gpt-4o</code> with <code>timeout=300</code></td>
</tr>
<tr>
<td style="text-align:left">Task queue</td>
<td style="text-align:left">AsyncTaskProcessor in-process priority queue</td>
</tr>
<tr>
<td style="text-align:left">Task storage</td>
<td style="text-align:left">Redis, degrading to process memory</td>
</tr>
<tr>
<td style="text-align:left">Checkpoints</td>
<td style="text-align:left">LangGraph SqliteSaver (<code>data/checkpoints/</code>), degrading to memory</td>
</tr>
<tr>
<td style="text-align:left">Memory</td>
<td style="text-align:left">ScriptMemory with three tiers: Redis / disk / Chroma</td>
</tr>
<tr>
<td style="text-align:left">Assets and routing</td>
<td style="text-align:left">Pydantic contract models + static capability registry + <code>settings.yaml</code> routing rules</td>
</tr>
</tbody>
</table>

<p>Each layer degrades independently: when Redis is unavailable, task records fall back to process memory; when SQLite is not writable, checkpoints switch to memory mode; when the LLM is unavailable, agents fall back to a rule engine. A single point of failure does not interrupt the workflow directly, but degraded task records and checkpoints cannot be recovered across processes.</p>

<p><code>video_model</code> (runway_gen2 / sora / veo / pika, etc.) only affects prompt style adaptation. PenShot does not call video models and does not include an FFmpeg compositing stage; since v0.4.3, the optional image-to-video routing only generates first-frame instructions and adaptation packages and does not perform actual video generation.</p>

<p>Callers can choose from four entry points, but all of them ultimately converge on <code>TaskFactory</code>: the Python API suits script embedding, the REST API suits service deployments, the MCP Server targets agent tool calls, and the CLI is for local debugging. The entry layer does not hold state; task progress is written back uniformly by the task layer.</p>

<h2>Node Composition</h2>
<p>The core workflow contains eight business nodes and four control nodes. Business nodes produce content; control nodes generate no content and only handle counting, routing, fallback, and finalization, so they do not participate in quality scoring.</p>


<div class="mermaid">flowchart TD
    subgraph Input [Input Layer]
        A1[Client / Upstream Agent] --&gt; A2[Python API / REST API / MCP / CLI]
        A2 --&gt; A3[Task Manager&lt;br/&gt;TaskFactory + Priority Queue]
    end
    subgraph Core [LangGraph Multi-Agent Core Workflow]
        direction TB
        P1[Script Parsing&lt;br/&gt;PARSE_SCRIPT] --&gt; P2[Asset Plan&lt;br/&gt;GENERATE_ASSETS]
        P2 --&gt; P3[Shot Segmentation&lt;br/&gt;SEGMENT_SHOT]
        P3 --&gt; C1[Loop Check&lt;br/&gt;LOOP_CHECK]
        C1 --&gt; P4[Fragment Splitting&lt;br/&gt;SPLIT_VIDEO]
        P4 --&gt; C1
        C1 --&gt; P5[Prompt Conversion&lt;br/&gt;CONVERT_PROMPT]
        P5 --&gt; P6[Model Routing&lt;br/&gt;ROUTE_MODEL]
        P6 --&gt; C1
        C1 --&gt; P7[Quality Audit&lt;br/&gt;AUDIT_QUALITY]
        P7 --&gt; P8[Continuity Guardian&lt;br/&gt;CONTINUITY_CHECK]
        P8 --&gt; P9[Output Generation&lt;br/&gt;GENERATE_OUTPUT]
        subgraph Control [Control and Exception Nodes]
            C2[Error Handling&lt;br/&gt;ERROR_HANDLER]
            C3[Human Intervention&lt;br/&gt;HUMAN_INTERVENTION]
        end
        C1 -.-&gt;|Loop Limit Exceeded| C2
        C1 -.-&gt;|Human Required| C3
        P1 -.-&gt;|Failure| C2
        P7 -.-&gt;|Failure| C2
    end
    subgraph Memory [Memory Layer]
        M1[(Short-term Memory&lt;br/&gt;Redis/File)]
        M2[(Mid-term Memory&lt;br/&gt;Disk Summaries)]
        M3[(Long-term Memory&lt;br/&gt;Chroma Vector Store)]
    end
    subgraph Output [Output Layer]
        O1[WorkflowOutputFixer&lt;br/&gt;Fragment Sequence Repair] --&gt; O2[JSON Result]
    end
    A3 --&gt; P1
    M1 --&gt; Core
    M2 --&gt; Core
    M3 --&gt; Core
    P9 --&gt; O1</div>


<table>
<thead>
<tr>
<th style="text-align:left">Business Node</th>
<th style="text-align:left">Responsibility</th>
<th style="text-align:left">Output</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">PARSE_SCRIPT</td>
<td style="text-align:left">Normalizes script format and extracts scenes, characters, actions, dialogue, and style anchors</td>
<td style="text-align:left"><code>ParsedScript</code></td>
</tr>
<tr>
<td style="text-align:left">GENERATE_ASSETS</td>
<td style="text-align:left">Generates an asset plan and backfill manifest for character turnarounds, prop stills, and scene anchors</td>
<td style="text-align:left"><code>AssetPlanDocument</code></td>
</tr>
<tr>
<td style="text-align:left">SEGMENT_SHOT</td>
<td style="text-align:left">Divides shot units and estimates durations</td>
<td style="text-align:left"><code>ShotSequence</code></td>
</tr>
<tr>
<td style="text-align:left">SPLIT_VIDEO</td>
<td style="text-align:left">Splits at a 5-second cap and writes continuity notes</td>
<td style="text-align:left"><code>FragmentSequence</code></td>
</tr>
<tr>
<td style="text-align:left">CONVERT_PROMPT</td>
<td style="text-align:left">Generates video and audio prompts</td>
<td style="text-align:left"><code>AIVideoInstructions</code></td>
</tr>
<tr>
<td style="text-align:left">ROUTE_MODEL</td>
<td style="text-align:left">Selects the target model via the capability registry and rules, and generates adaptation packages</td>
<td style="text-align:left"><code>RoutePlan</code></td>
</tr>
<tr>
<td style="text-align:left">AUDIT_QUALITY</td>
<td style="text-align:left">11 rule checks, in-depth LLM review, severity-based status determination, and pass-rate scoring</td>
<td style="text-align:left"><code>QualityAuditReport</code></td>
</tr>
<tr>
<td style="text-align:left">CONTINUITY_CHECK</td>
<td style="text-align:left">Six base checks, plus contract anchors, cross-chunk transitions, and style drift</td>
<td style="text-align:left"><code>ContinuityCheckResult</code></td>
</tr>
</tbody>
</table>

<table>
<thead>
<tr>
<th style="text-align:left">Control Node</th>
<th style="text-align:left">Responsibility</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">LOOP_CHECK</td>
<td style="text-align:left">Global counting, limit checks, stage advancement</td>
</tr>
<tr>
<td style="text-align:left">ERROR_HANDLER</td>
<td style="text-align:left">Classifies errors and selects the rollback node</td>
</tr>
<tr>
<td style="text-align:left">HUMAN_INTERVENTION</td>
<td style="text-align:left">Receives human decisions; asset prompt edits can return to the asset node</td>
</tr>
<tr>
<td style="text-align:left">GENERATE_OUTPUT</td>
<td style="text-align:left">Assembles the final result</td>
</tr>
</tbody>
</table>

<p>LangGraph registers 12 nodes in total: the eight business nodes above plus four control nodes; <code>END</code> is a termination marker and is not counted as a registered node. After splitting, segmentation, conversion, and routing succeed, control first passes through LOOP_CHECK, which handles global counting and stage advancement, while node-level limits are maintained by each stage's decision function. Quality audit and continuity guardian do not pass through LOOP_CHECK. For detailed rules, see <a href="/docs/core-design/nodes">Workflow Nodes</a>.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Stage</th>
<th style="text-align:left">Primary Artifact</th>
<th style="text-align:left">Key Content</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">PARSE_SCRIPT</td>
<td style="text-align:left"><code>ParsedScript</code></td>
<td style="text-align:left">Scenes, characters, element sequence, <code>global_metadata</code></td>
</tr>
<tr>
<td style="text-align:left">GENERATE_ASSETS</td>
<td style="text-align:left"><code>asset_plan</code> / <code>asset_manifest</code></td>
<td style="text-align:left">Asset specifications, usage scope, backfill bindings</td>
</tr>
<tr>
<td style="text-align:left">SEGMENT_SHOT</td>
<td style="text-align:left"><code>ShotSequence</code></td>
<td style="text-align:left">Shot start and end times, shot size, duration, main character</td>
</tr>
<tr>
<td style="text-align:left">SPLIT_VIDEO</td>
<td style="text-align:left"><code>FragmentSequence</code></td>
<td style="text-align:left">Fragments of no more than 5 seconds each, with continuity notes</td>
</tr>
<tr>
<td style="text-align:left">CONVERT_PROMPT</td>
<td style="text-align:left"><code>AIVideoInstructions</code></td>
<td style="text-align:left">Bilingual prompts, negative prompts, audio, model tags</td>
</tr>
<tr>
<td style="text-align:left">ROUTE_MODEL</td>
<td style="text-align:left"><code>instructions.route_plan</code></td>
<td style="text-align:left">Target model, routing mode, first-frame instructions, blocked fragments</td>
</tr>
<tr>
<td style="text-align:left">AUDIT_QUALITY</td>
<td style="text-align:left"><code>QualityAuditReport</code></td>
<td style="text-align:left">Score, status, violation list, repair suggestions</td>
</tr>
<tr>
<td style="text-align:left">CONTINUITY_CHECK</td>
<td style="text-align:left"><code>ContinuityCheckResult</code></td>
<td style="text-align:left">Issues graded by severity, along with their source stages</td>
</tr>
</tbody>
</table>

<p>Nodes share a single <code>PipelineState</code> state object: <code>task_id</code> and <code>script_id</code> identify the task, <code>domain</code> holds each stage's artifacts (<code>parsed_script</code>, <code>asset_plan</code>, <code>asset_manifest</code>, <code>shot_sequence</code>, <code>fragment_sequence</code>, <code>instructions</code>, <code>audit_report</code>, <code>continuity_issues</code>, <code>repair_params</code>), and <code>execution</code> holds the loop counters and stage status. Conditional edges read <code>execution</code>, <code>domain</code>, and top-level fields, and the routing functions explicitly handle fields from each layer.</p>

<p>For how routing artifacts are consumed, see <a href="/docs/advanced/model-routing">Model Routing</a>; for the asset plan and downstream backfill, see <a href="/docs/advanced/asset-handoff">Asset Plan and Handoff</a>; for the two-stage rules on first frames and image-to-video, see <a href="/docs/advanced/first-frame">First Frame and Image-to-Video</a>.</p>

<h2>Workflow and Decision Routing</h2>
<p>After each business node executes, <code>PipelineDecision</code> converges the outcome into one of eight states, which LangGraph conditional edges then use for routing.</p>


<div class="mermaid">flowchart TD
    Start([Start / Script Input]) --&gt; Parse[Script Parsing]
    Parse --&gt; Decision1{Parse Result Decision}
    Decision1 --&gt;|Success| Assets[Asset Plan]
    Decision1 --&gt;|Retry Needed| Parse
    Decision1 --&gt;|Critical Failure| Error[Error Handling]
    Decision1 --&gt;|Human Intervention Needed| Human[Human Intervention]
    Assets --&gt; DecisionA{Asset Result Decision}
    DecisionA --&gt;|Success / Partial Success| Split[Shot Segmentation]
    DecisionA --&gt;|Critical Failure| Error
    DecisionA --&gt;|Human Intervention Needed| Human
    Split --&gt; Decision2{Segmentation Result Decision}
    Decision2 --&gt;|Success| Loop{Loop Check&lt;br/&gt;LOOP_CHECK}
    Decision2 --&gt;|Retry / Repair Needed| Split
    Decision2 --&gt;|Critical Failure / Limit Exceeded| Error
    Loop --&gt;|Stage Advance| Fragment[Fragment Splitting]
    Fragment --&gt; Decision3{Split Result Decision}
    Decision3 --&gt;|Success| Loop
    Decision3 --&gt;|Retry / Repair Needed| Fragment
    Decision3 --&gt;|Critical Failure / Limit Exceeded| Error
    Loop --&gt;|Stage Advance| Prompt[Prompt Conversion]
    Prompt --&gt; DecisionP{Generation Result Decision}
    DecisionP --&gt;|Pass| Route[Model Routing]
    DecisionP --&gt;|Retry / Repair Needed| Prompt
    DecisionP --&gt;|Critical Failure| Error
    Route --&gt; DecisionR{Routing Result Decision}
    DecisionR --&gt;|Success / Degraded| Loop
    DecisionR --&gt;|Retry / Repair Needed| Route
    DecisionR --&gt;|Critical Failure| Error
    Loop --&gt;|Stage Advance| Audit[Quality Audit]
    Audit --&gt; Decision4{Audit Result Decision}
    Decision4 --&gt;|Pass / Minor Issues| Continuity[Continuity Guardian]
    Decision4 --&gt;|Retry / Repair Needed| Prompt
    Decision4 --&gt;|Human Intervention Needed| Human
    Decision4 --&gt;|Failure / Abort| Error
    Continuity --&gt; Decision5{Continuity Decision}
    Decision5 --&gt;|Pass| Output[Generate Output]
    Decision5 --&gt;|Repair by Issue Source| Fix[Segment/Split/Convert/Parse]
    Decision5 --&gt;|Human Intervention Needed| Human
    Decision5 --&gt;|Critical Failure| Error
    Fix --&gt; Loop
    Output --&gt; End([Workflow Complete])
    Error --&gt; DecisionE{Error Handling Decision}
    DecisionE --&gt;|Roll Back by Error Source| Node[Corresponding Stage Node]
    DecisionE --&gt;|Human Intervention Needed| Human
    DecisionE --&gt;|Abort Workflow| End
    Human --&gt; DecisionH{Human Decision}
    DecisionH --&gt;|Continue Workflow| Output
    DecisionH --&gt;|Restart| Parse
    DecisionH --&gt;|Adjust Prompts| Prompt
    DecisionH --&gt;|Edit Asset Prompts| Assets
    DecisionH --&gt;|Retry Failure| Error
    DecisionH --&gt;|Abort Workflow| End</div>


<table>
<thead>
<tr>
<th style="text-align:left">State</th>
<th style="text-align:left">Meaning</th>
<th style="text-align:left">Next Action</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">SUCCESS</td>
<td style="text-align:left">Fully successful</td>
<td style="text-align:left">Proceed to the next node</td>
</tr>
<tr>
<td style="text-align:left">VALID</td>
<td style="text-align:left">Minor issues present</td>
<td style="text-align:left">Release</td>
</tr>
<tr>
<td style="text-align:left">NEEDS_RETRY</td>
<td style="text-align:left">Retry required</td>
<td style="text-align:left">Re-run the current node</td>
</tr>
<tr>
<td style="text-align:left">NEEDS_REPAIR</td>
<td style="text-align:left">Repair required</td>
<td style="text-align:left">Re-run with repair parameters</td>
</tr>
<tr>
<td style="text-align:left">NEEDS_HUMAN</td>
<td style="text-align:left">Human intervention required</td>
<td style="text-align:left">Hand off to the human node</td>
</tr>
<tr>
<td style="text-align:left">NEEDS_ASSET_EDIT</td>
<td style="text-align:left">Manual asset prompt editing required</td>
<td style="text-align:left">Return to the asset plan node</td>
</tr>
<tr>
<td style="text-align:left">FAILED</td>
<td style="text-align:left">General failure</td>
<td style="text-align:left">Hand off to error handling</td>
</tr>
<tr>
<td style="text-align:left">ABORT</td>
<td style="text-align:left">Abort workflow</td>
<td style="text-align:left">End</td>
</tr>
</tbody>
</table>

<p>SUCCESS and VALID both mean release, but they differ semantically: SUCCESS is considered fully qualified, while VALID indicates acceptable minor issues—execution continues with known defects but without repair parameters. Only NEEDS_REPAIR passes repair parameters to the next generation round; NEEDS_RETRY only resets the current node and does not modify inputs. NEEDS_ASSET_EDIT is triggered by human intervention and only allows editing asset prompts, without changing locked fields such as character identity.</p>

<h3>Decision Routing Table</h3>
<table>
<thead>
<tr>
<th style="text-align:left">Node</th>
<th style="text-align:left">Pass</th>
<th style="text-align:left">Repair</th>
<th style="text-align:left">Human / Failure</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">PARSE_SCRIPT</td>
<td style="text-align:left">GENERATE_ASSETS</td>
<td style="text-align:left">Self (RETRY)</td>
<td style="text-align:left">HUMAN / ERROR</td>
</tr>
<tr>
<td style="text-align:left">GENERATE_ASSETS</td>
<td style="text-align:left">SEGMENT_SHOT</td>
<td style="text-align:left">- (failure does not block)</td>
<td style="text-align:left">HUMAN / ERROR</td>
</tr>
<tr>
<td style="text-align:left">SEGMENT_SHOT</td>
<td style="text-align:left">LOOP_CHECK</td>
<td style="text-align:left">Self (RETRY / REPAIR)</td>
<td style="text-align:left">HUMAN / ERROR</td>
</tr>
<tr>
<td style="text-align:left">SPLIT_VIDEO</td>
<td style="text-align:left">LOOP_CHECK</td>
<td style="text-align:left">Self (RETRY / REPAIR)</td>
<td style="text-align:left">HUMAN / ERROR</td>
</tr>
<tr>
<td style="text-align:left">CONVERT_PROMPT</td>
<td style="text-align:left">ROUTE_MODEL</td>
<td style="text-align:left">Self (RETRY / REPAIR)</td>
<td style="text-align:left">HUMAN / ERROR</td>
</tr>
<tr>
<td style="text-align:left">ROUTE_MODEL</td>
<td style="text-align:left">LOOP_CHECK (VALID also advances)</td>
<td style="text-align:left">Self (RETRY / REPAIR)</td>
<td style="text-align:left">HUMAN / ERROR</td>
</tr>
<tr>
<td style="text-align:left">LOOP_CHECK</td>
<td style="text-align:left">Advances by stage: segmentation / splitting / conversion / audit</td>
<td style="text-align:left">-</td>
<td style="text-align:left">HUMAN / ERROR</td>
</tr>
<tr>
<td style="text-align:left">AUDIT_QUALITY</td>
<td style="text-align:left">CONTINUITY_CHECK</td>
<td style="text-align:left">CONVERT_PROMPT</td>
<td style="text-align:left">HUMAN / ERROR; ABORT→END</td>
</tr>
<tr>
<td style="text-align:left">CONTINUITY_CHECK</td>
<td style="text-align:left">GENERATE_OUTPUT</td>
<td style="text-align:left">By source: PARSE / SEGMENT / SPLIT / CONVERT</td>
<td style="text-align:left">HUMAN / ERROR</td>
</tr>
<tr>
<td style="text-align:left">HUMAN_INTERVENTION</td>
<td style="text-align:left">GENERATE_OUTPUT</td>
<td style="text-align:left">RETRY→PARSE; REPAIR→CONVERT; ASSET_EDIT→ASSETS</td>
<td style="text-align:left">Waits in place; ABORT→END</td>
</tr>
<tr>
<td style="text-align:left">ERROR_HANDLER</td>
<td style="text-align:left">Rolls back by error source</td>
<td style="text-align:left">-</td>
<td style="text-align:left">HUMAN; ABORT→END</td>
</tr>
</tbody>
</table>

<p>A quality audit failure does not re-run the audit; instead it returns to CONVERT_PROMPT to regenerate. The continuity check routes dynamically by issue source: character or scene issues return to parsing or segmentation, fragment duration issues return to splitting, and prompt issues return to conversion; only when the source cannot be located or repair rounds are exhausted does it hand off to a human. Repair targets are written to <code>domain.repair_params</code> and read by the corresponding node.</p>

<p>After GENERATE_OUTPUT aggregates the artifacts from each stage, WorkflowOutputFixer applies structural repairs to the fragment sequence and then serializes it as JSON returned to the caller. This layer only performs structural repairs and does not call the model again.</p>

<h3>Task Sequence Overview</h3>
<p>The following sequence shows one task from submission and enqueueing through the eight-stage execution to the result callback. The diagram omits individual LOOP_CHECK interventions; task state is written to Redis through TaskRepository.</p>


<div class="mermaid">sequenceDiagram
    autonumber
    participant User as User/Caller
    participant API as API/MCP Interface
    participant TF as TaskFactory
    participant Q as Task Queue
    participant WP as AsyncTaskProcessor
    participant WF as Workflow
    participant Parser as Script Parsing
    participant Assets as Asset Plan
    participant Shot as Shot Segmentation
    participant Split as Fragment Splitting
    participant Prompt as Prompt Conversion
    participant Router as Model Routing
    participant QA as Quality Audit
    participant CG as Continuity Guardian
    participant Redis as Redis
    participant Callback as Callback Service
    User-&gt;&gt;API: 1. Submit script
    API-&gt;&gt;TF: 2. Create task
    TF-&gt;&gt;Redis: 3. Save task state (PENDING)
    TF--&gt;&gt;API: 4. Return task_id
    API--&gt;&gt;User: 5. Return task_id
    TF-&gt;&gt;Q: 6. Enqueue task (by priority)
    Q--&gt;&gt;TF: 7. Enqueued
    TF-&gt;&gt;Redis: 8. Update state (PROCESSING)
    loop Concurrency control
        WP-&gt;&gt;Q: 9. Fetch task
        Q--&gt;&gt;WP: 10. Return task
        WP-&gt;&gt;WF: 11. Start workflow
    end
    WF-&gt;&gt;Parser: 12. Parse script
    Parser--&gt;&gt;WF: 13. Return ParsedScript
    WF-&gt;&gt;Redis: 14. Save intermediate result
    WF-&gt;&gt;Assets: 15. Generate asset plan
    Assets--&gt;&gt;WF: 16. Return AssetPlanDocument
    WF-&gt;&gt;Redis: 17. Save asset_plan.json
    WF-&gt;&gt;Shot: 18. Segment shots
    Shot--&gt;&gt;WF: 19. Return ShotSequence
    WF-&gt;&gt;Split: 20. Split fragments
    Split--&gt;&gt;WF: 21. Return FragmentSequence
    WF-&gt;&gt;Prompt: 22. Generate prompts
    Prompt--&gt;&gt;WF: 23. Return AIVideoInstructions
    WF-&gt;&gt;Router: 24. Route target model
    Router--&gt;&gt;WF: 25. Return RoutePlan
    WF-&gt;&gt;Redis: 26. Save prompt_converter_result.json
    WF-&gt;&gt;QA: 27. Quality audit
    QA-&gt;&gt;QA: 28. 11 rule checks + LLM review
    QA--&gt;&gt;WF: 29. Return AuditReport
    alt Audit passed
        WF-&gt;&gt;CG: 30. Continuity check
        CG--&gt;&gt;WF: 31. Check passed
    else Repair needed
        WF-&gt;&gt;WF: 32. Write state.repair_params
        Note over WF,Prompt: NEEDS_REPAIR returns to prompt conversion to regenerate
    end
    WF-&gt;&gt;WF: 33. Assemble final result
    WF-&gt;&gt;Redis: 34. Save result (SUCCESS)
    WF-&gt;&gt;Callback: 35. Trigger callback (if any)
    WF--&gt;&gt;WP: 36. Return result
    WP--&gt;&gt;TF: 37. Task complete
    User-&gt;&gt;API: 38. Query result
    API-&gt;&gt;TF: 39. Fetch result
    TF-&gt;&gt;Redis: 40. Read result
    Redis--&gt;&gt;TF: 41. Return result
    TF--&gt;&gt;API: 42. Return TaskResponse
    API--&gt;&gt;User: 43. Return storyboard data</div>


<h2>Three-Tier Loop Protection</h2>
<p>Three independent counters constrain node spinning, stage retries, and the global budget respectively; hitting any one of them trips the circuit breaker.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Tier</th>
<th style="text-align:left">Counter</th>
<th style="text-align:left">Limit</th>
<th style="text-align:left">Increment Timing</th>
<th style="text-align:left">Consequence at Limit</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Node level</td>
<td style="text-align:left"><code>node_current_loops</code></td>
<td style="text-align:left"><code>node_max_loops</code> (2~5)</td>
<td style="text-align:left">Each time a stage decision function enters the current node</td>
<td style="text-align:left">Segmentation / splitting / routing hand off to a human; the rest become FAILED</td>
</tr>
<tr>
<td style="text-align:left">Stage level</td>
<td style="text-align:left"><code>stage_current_retries</code></td>
<td style="text-align:left"><code>stage_max_retries</code> (2~3)</td>
<td style="text-align:left">Quality falls short and a retry with repair parameters is needed</td>
<td style="text-align:left">Hand off to a human or repair</td>
</tr>
<tr>
<td style="text-align:left">Global level</td>
<td style="text-align:left"><code>global_current_loops</code></td>
<td style="text-align:left"><code>max_total_loops × 2</code> (default 40)</td>
<td style="text-align:left">Every pass through LOOP_CHECK</td>
<td style="text-align:left">Immediately FAILED</td>
</tr>
</tbody>
</table>

<table>
<thead>
<tr>
<th style="text-align:left">Node</th>
<th style="text-align:left"><code>node_max_loops</code></th>
<th style="text-align:left"><code>stage_max_retries</code></th>
<th style="text-align:left">Consequence When Node Limit Is Hit</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">PARSE_SCRIPT</td>
<td style="text-align:left">3</td>
<td style="text-align:left">3</td>
<td style="text-align:left">FAILED</td>
</tr>
<tr>
<td style="text-align:left">GENERATE_ASSETS</td>
<td style="text-align:left">2</td>
<td style="text-align:left">2</td>
<td style="text-align:left">FAILED</td>
</tr>
<tr>
<td style="text-align:left">SEGMENT_SHOT</td>
<td style="text-align:left">5</td>
<td style="text-align:left">3</td>
<td style="text-align:left">Hand off to human</td>
</tr>
<tr>
<td style="text-align:left">SPLIT_VIDEO</td>
<td style="text-align:left">5</td>
<td style="text-align:left">3</td>
<td style="text-align:left">Hand off to human</td>
</tr>
<tr>
<td style="text-align:left">CONVERT_PROMPT</td>
<td style="text-align:left">5</td>
<td style="text-align:left">3</td>
<td style="text-align:left">FAILED</td>
</tr>
<tr>
<td style="text-align:left">ROUTE_MODEL</td>
<td style="text-align:left">5</td>
<td style="text-align:left">2</td>
<td style="text-align:left">Hand off to human</td>
</tr>
<tr>
<td style="text-align:left">AUDIT_QUALITY</td>
<td style="text-align:left">3</td>
<td style="text-align:left">2</td>
<td style="text-align:left">FAILED</td>
</tr>
<tr>
<td style="text-align:left">CONTINUITY_CHECK</td>
<td style="text-align:left">5</td>
<td style="text-align:left">2</td>
<td style="text-align:left">FAILED</td>
</tr>
<tr>
<td style="text-align:left">ERROR_HANDLER</td>
<td style="text-align:left">5</td>
<td style="text-align:left">-</td>
<td style="text-align:left">Hand off to human</td>
</tr>
<tr>
<td style="text-align:left">HUMAN_INTERVENTION</td>
<td style="text-align:left">2</td>
<td style="text-align:left">-</td>
<td style="text-align:left">Wait for human input</td>
</tr>
</tbody>
</table>

<p><code>node_max_loops</code> prevents a node from spinning inside the graph; <code>stage_max_retries</code> increments only when that stage's quality falls short and a retry with repair parameters is needed. A separate <code>max_continuity_retries=3</code> controls the continuity repair loop. When the global counter reaches 80% of its limit, a Warning log is emitted; once the limit is hit, no further retries occur.</p>

<h2>Task Queue and Persistence</h2>
<p>Tasks are enqueued in the order CRITICAL &gt; HIGH &gt; NORMAL &gt; LOW, and AsyncTaskProcessor fetches them by priority under a concurrency semaphore. Defaults are <code>max_concurrent=10</code> and <code>queue_size=1000</code>; the queue is a plain <code>list</code> with ordered insertion on enqueue, and <code>cancel_task</code> iterates and deletes by task_id.</p>

<p>Task records use <code>task_id</code> as the primary key and store the state, current stage, progress, result metadata, and timestamps. The state moves from PENDING to PROCESSING, and the result is written once execution finishes; <code>recover_task(task_id)</code> can soft-reset a single task to PENDING, set its stage to recovered, and reset progress to zero, for manual re-submission.</p>

<p><code>get_queue_status()</code> returns six fields: <code>queue_length</code>, <code>queue_waiting</code>, <code>active_tasks</code>, <code>max_concurrent</code>, <code>queue_max_size</code>, and <code>queue_usage_percent</code>.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Storage</th>
<th style="text-align:left">Implementation</th>
<th style="text-align:left">Content</th>
<th style="text-align:left">Degradation</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Task records</td>
<td style="text-align:left">TaskRepository: <code>penshot:tasks:data:{task_id}</code> + index set <code>penshot:tasks:ids</code>, TTL 86400 seconds</td>
<td style="text-align:left">State, stage, progress, result metadata</td>
<td style="text-align:left">Redis unavailable → process memory</td>
</tr>
<tr>
<td style="text-align:left">Workflow checkpoints</td>
<td style="text-align:left">WorkflowCheckpointer: <code>data/checkpoints/{script_id}/task_{task_id}.db</code></td>
<td style="text-align:left">Graph execution position and intermediate state of each stage</td>
<td style="text-align:left">Directory not writable or dependency missing → memory mode</td>
</tr>
</tbody>
</table>

<p>Task records and workflow checkpoints are independent of each other: the former serves task queries and recovery filtering, while the latter stores the graph execution position and intermediate state; the two do not share storage.</p>

<p>At startup, <code>recover_pending_tasks(max_age_hours=2)</code> selects PENDING / PROCESSING tasks from within the last 2 hours, rebuilds them at NORMAL priority, and appends them to the tail of the queue. Recovery re-runs from the task's starting point rather than resuming from a checkpoint; tasks outside the window are neither marked nor deleted and simply wait for their TTL to expire. For checkpoint details, see <a href="/docs/core-design/checkpoint">Checkpoints and Recovery</a>.</p>

<h2>Quality Repair Loop</h2>
<p>Quality assurance uses “lightweight pre-checks + heavy final checks”: nodes deal with local issues such as format, duration, and empty values, while AUDIT_QUALITY performs centralized rule-based and in-depth LLM review and converts issues into repair parameters.</p>

<p>Pre-checks and the final review have clearly separated duties: in-node checks only handle format, duration, and empty-value issues that the node itself can repair, preventing obviously unqualified artifacts from reaching downstream; AUDIT_QUALITY reads the complete prompt package and routing results, merges rule checks with in-depth LLM review, and produces a report. Repair costs more than a single generation, so only issues that reach the repair threshold are sent back, while minor issues are released directly.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Check</th>
<th style="text-align:left">Timing</th>
<th style="text-align:left">Content</th>
<th style="text-align:left">Repair</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">In-node basic checks</td>
<td style="text-align:left">During execution of each business node</td>
<td style="text-align:left">Format, duration, empty values</td>
<td style="text-align:left">The node produces an issue list</td>
</tr>
<tr>
<td style="text-align:left">Unified in-depth checks</td>
<td style="text-align:left">After ROUTE_MODEL</td>
<td style="text-align:left">11 rules + LLM coherence/consistency/semantic review</td>
<td style="text-align:left">Generates repair parameters and returns to CONVERT_PROMPT</td>
</tr>
<tr>
<td style="text-align:left">Cross-fragment consistency</td>
<td style="text-align:left">CONTINUITY_CHECK</td>
<td style="text-align:left">Character, prop, scene, action, style, time</td>
<td style="text-align:left">Handled by source stage and severity</td>
</tr>
</tbody>
</table>

<p>The 11 rule checks cover: fragment duration, prompt content, prompt length, fragment count, model support, appearance anchor contamination, contract violations, shot size vs. prompt consistency, camera movement vs. prompt consistency, style and lighting conflicts, and asset usage. After the rule report and the LLM report are merged, the status is determined by severity rules and the score is calculated from the check pass rate.</p>

<p>Repair parameters are written into <code>state.domain.repair_params</code> keyed by <code>PipelineNode</code>, and each node reads only its own keys; instance state is cleared after successful application. Repair retries count toward both the stage-level and global-level counters, so they cannot loop indefinitely. The status is determined by severity rules: any ERROR → <code>FAILED</code>, any CRITICAL → <code>CRITICAL_ISSUES</code>, two MAJOR or one MAJOR plus two MODERATE → <code>MAJOR_ISSUES</code>, any MODERATE → <code>MODERATE_ISSUES</code>, any WARNING or a check pass rate below 90% → <code>MINOR_ISSUES</code>, and all clear → <code>PASSED</code>. The score is the check pass rate minus violation deductions (INFO 1%, WARNING 5%, MODERATE 15%, MAJOR 30%, CRITICAL 50%, ERROR 100%, capped by count). MINOR with no more than 3 violations is released, and FAILED with a score ≥80 is likewise released; since 0.4.9, moderate issues that the current repair round has honestly marked as “no automatic strategy” no longer repeatedly trigger repair; when critical or major issues exceed 2, <code>needs_human_review</code> is set.</p>

<h2>Error Handling</h2>
<p>ERROR_HANDLER defines seven error classes (NETWORK / TIMEOUT / RATE_LIMIT / VALIDATION / CONFIG / BUSINESS / UNKNOWN), four severity levels (LOW~CRITICAL), and six actions (RETRY / DELAY_RETRY / REPAIR / HUMAN / ABORT / IGNORE). Rollback targets are mapped by error source: audit or continuity failures → CONVERT_PROMPT; loop check failures or unknown sources → PARSE_SCRIPT. Asset and routing sources are not in the mapping table and default to rolling back to PARSE_SCRIPT.</p>

<p>The recovery strategy uses the error source to determine the rollback target and the severity to determine whether a human is needed; ABORT does not enter error handling and directly ends graph execution. The error handling node itself also has a loop limit, avoiding repeated cycles between rollback and renewed failure.</p>

<h3>Key Defaults</h3>
<table>
<thead>
<tr>
<th style="text-align:left">Parameter</th>
<th style="text-align:left">Default</th>
<th style="text-align:left">Layer</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>max_concurrent</code></td>
<td style="text-align:left">10</td>
<td style="text-align:left">Task Layer</td>
</tr>
<tr>
<td style="text-align:left"><code>queue_size</code></td>
<td style="text-align:left">1000</td>
<td style="text-align:left">Task Layer</td>
</tr>
<tr>
<td style="text-align:left">Task record TTL</td>
<td style="text-align:left">86400 seconds</td>
<td style="text-align:left">Task Layer</td>
</tr>
<tr>
<td style="text-align:left"><code>max_age_hours</code></td>
<td style="text-align:left">2 hours</td>
<td style="text-align:left">Task Layer</td>
</tr>
<tr>
<td style="text-align:left">LLM <code>timeout</code></td>
<td style="text-align:left">300 seconds (default gpt-4o config)</td>
<td style="text-align:left">Agent Layer</td>
</tr>
<tr>
<td style="text-align:left"><code>InputState.timeout</code></td>
<td style="text-align:left">600 seconds</td>
<td style="text-align:left">Workflow Layer</td>
</tr>
<tr>
<td style="text-align:left"><code>workflow_timeout</code></td>
<td style="text-align:left">1800 seconds (fallback only when timeout is not passed)</td>
<td style="text-align:left">Workflow Layer</td>
</tr>
<tr>
<td style="text-align:left"><code>max_fragment_duration</code></td>
<td style="text-align:left">5.0 seconds</td>
<td style="text-align:left">Workflow Layer</td>
</tr>
<tr>
<td style="text-align:left"><code>duration_split_threshold</code></td>
<td style="text-align:left">5.5 seconds</td>
<td style="text-align:left">Workflow Layer</td>
</tr>
<tr>
<td style="text-align:left"><code>max_total_loops × 2</code></td>
<td style="text-align:left">40</td>
<td style="text-align:left">Workflow Layer</td>
</tr>
<tr>
<td style="text-align:left"><code>max_continuity_retries</code></td>
<td style="text-align:left">3</td>
<td style="text-align:left">Workflow Layer</td>
</tr>
</tbody>
</table>

<p>The following issues are all reproducible in the current version and should be evaluated item by item before deployment; paths marked “not wired” will not roll back automatically.</p>

<h2>Current Limitations</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Limitation</th>
<th style="text-align:left">Behavior</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Incomplete timeout protection</td>
<td style="text-align:left"><code>asyncio.wait_for</code> wraps the synchronous <code>workflow.invoke()</code>, which blocks the event loop, so the timeout may never fire; the practical fallback is the LLM <code>timeout</code> plus loop limits, and production deployments should add a process-level watchdog</td>
</tr>
<tr>
<td style="text-align:left">Checkpoints do not participate in recovery</td>
<td style="text-align:left">Checkpoints are written when the graph is compiled, but the recovery flow still re-runs from the task's starting point; there is no interface to resume by thread_id</td>
</tr>
<tr>
<td style="text-align:left">Limited recovery semantics</td>
<td style="text-align:left">Tasks older than 2 hours are silently skipped; after recovery, priority is uniformly set to NORMAL and appended to the tail of the queue</td>
</tr>
<tr>
<td style="text-align:left">Inconsistent loop warning semantics</td>
<td style="text-align:left">The node-level and global-level 80% warnings share <code>loop_warning_issued</code>, so only whichever triggers first emits an alert; node limit checks use <code>&gt;=</code></td>
</tr>
<tr>
<td style="text-align:left">Global limit derivation mismatch</td>
<td style="text-align:left"><code>global_max_loops</code> is actually <code>max_total_loops × 2</code> (default 40), which contradicts the comment describing it as the “sum of each node's limit”</td>
</tr>
<tr>
<td style="text-align:left">Asset failures do not block</td>
<td style="text-align:left">When asset generation is not enabled or everything fails, the main flow continues with only prompts, backed by first-frame instructions; the task is never aborted because assets are missing</td>
</tr>
<tr>
<td style="text-align:left">Static capability registry</td>
<td style="text-align:left">Model capabilities (duration, image-to-video, camera control) are hard-coded, so new models require code changes or registry extension followed by redeployment</td>
</tr>
<tr>
<td style="text-align:left">Queue does not span processes</td>
<td style="text-align:left"><code>AsyncTaskProcessor</code> is an in-process priority queue, so with multi-replica deployments each process schedules independently and the queue is not shared</td>
</tr>
</tbody>
</table>

<p>For implementation details and source entry points, see the <a href="https://github.com/neopen/story-shot-agent">GitHub repository</a>; for node-level rules see <a href="/docs/core-design/nodes">Workflow Nodes</a>, and for cross-fragment consistency see <a href="/docs/core-design/consistency">Consistency Strategy</a>.</p>
