---
title: "Workflow Nodes"
sidebar_label: "Workflow Nodes"
description: "Responsibilities, inputs and outputs, core rules, and failure handling of PenShot's eight business nodes: script parsing, asset generation, shot segmentation, video splitting, instruction conversion, model routing, quality review, and continuity guardian."
keywords: ["workflow nodes","script parsing","asset generation","shot segmentation","video splitting","instruction conversion","model routing","quality review","continuity guardian","multi-agent"]
---

<p>PenShot's eight-stage workflow is orchestrated by LangGraph: each business node completes one round of content production, a decision function returns one of eight states, and control then proceeds to the next node, retries, repairs, or hands off to a human.</p>

<h2>Node Overview</h2>
<p>Business nodes execute in the order “parse → asset plan → segmentation → splitting → conversion → model routing → audit → guardian”; after segmentation, splitting, conversion, and routing succeed, control first passes through LOOP_CHECK, while error handling and human intervention provide the global fallback.</p>


<div class="mermaid">graph TD
    Start[Start / Script Input] --&gt; Parse[Script Parsing]
    Parse --&gt; Decision1{Parse Result Decision}
    Decision1 --&gt;|SUCCESS| Assets[Asset Plan]
    Decision1 --&gt;|NEEDS_RETRY| Parse
    Decision1 --&gt;|NEEDS_HUMAN| Human[Human Intervention]
    Decision1 --&gt;|FAILED| Error[Error Handling]
    Assets --&gt; DecisionA{Asset Result Decision}
    DecisionA --&gt;|SUCCESS/VALID| Split[Shot Segmentation]
    DecisionA --&gt;|NEEDS_HUMAN| Human
    DecisionA --&gt;|FAILED| Error
    Split --&gt; Decision2{Segmentation Result Decision}
    Decision2 --&gt;|SUCCESS| Loop{Loop Check&lt;br/&gt;LOOP_CHECK}
    Decision2 --&gt;|NEEDS_RETRY/NEEDS_REPAIR| Split
    Decision2 --&gt;|FAILED| Error
    Loop --&gt;|Stage Advance| Fragment[Fragment Splitting]
    Fragment --&gt; Decision3{Split Result Decision}
    Decision3 --&gt;|SUCCESS| Loop
    Decision3 --&gt;|NEEDS_RETRY/NEEDS_REPAIR| Fragment
    Decision3 --&gt;|NEEDS_HUMAN| Human
    Decision3 --&gt;|FAILED| Error
    Loop --&gt;|Stage Advance| Prompt[Prompt Conversion]
    Prompt --&gt; DecisionP{Generation Result Decision}
    DecisionP --&gt;|SUCCESS/VALID| Route[Model Routing]
    DecisionP --&gt;|NEEDS_RETRY/NEEDS_REPAIR| Prompt
    DecisionP --&gt;|FAILED| Error
    Route --&gt; DecisionR{Routing Result Decision}
    DecisionR --&gt;|SUCCESS/VALID| Loop
    DecisionR --&gt;|NEEDS_RETRY/NEEDS_REPAIR| Route
    DecisionR --&gt;|NEEDS_HUMAN| Human
    DecisionR --&gt;|FAILED| Error
    Loop --&gt;|Stage Advance| Audit[Quality Audit]
    Audit --&gt; Decision4{Audit Result Decision}
    Decision4 --&gt;|SUCCESS| Continuity[Continuity Guardian]
    Decision4 --&gt;|VALID| Continuity
    Decision4 --&gt;|NEEDS_RETRY/NEEDS_REPAIR| Prompt
    Decision4 --&gt;|NEEDS_HUMAN| Human
    Decision4 --&gt;|FAILED| Error
    Continuity --&gt; Decision5{Continuity Decision}
    Decision5 --&gt;|SUCCESS/VALID| Output[Generate Output]
    Decision5 --&gt;|Repair by Source| FixNode[Parse/Segment/Split/Convert]
    Decision5 --&gt;|NEEDS_HUMAN| Human
    Decision5 --&gt;|FAILED| Error
    Output --&gt; End[Workflow Complete]
    Error --&gt; DecisionE{Error Handling Decision}
    DecisionE --&gt;|Roll Back by Source| Node[Corresponding Stage Node]
    DecisionE --&gt;|NEEDS_HUMAN| Human
    DecisionE --&gt;|ABORT| End
    Human --&gt; DecisionH{Human Decision}
    DecisionH --&gt;|SUCCESS/VALID| Output
    DecisionH --&gt;|NEEDS_RETRY| Parse
    DecisionH --&gt;|NEEDS_REPAIR| Prompt
    DecisionH --&gt;|NEEDS_ASSET_EDIT| Assets
    DecisionH --&gt;|ABORT| End
    DecisionH --&gt;|FAILED| Error
    style Start fill:#4CAF50,color:white
    style End fill:#F44336,color:white
    style Human fill:#FF9800,color:black
    style Error fill:#9E9E9E,color:white
    style Loop fill:#FFEB3B,color:black
    style Parse fill:#2196F3,color:white
    style Assets fill:#2196F3,color:white
    style Split fill:#2196F3,color:white
    style Fragment fill:#2196F3,color:white
    style Prompt fill:#2196F3,color:white
    style Route fill:#2196F3,color:white
    style Audit fill:#2196F3,color:white
    style Continuity fill:#2196F3,color:white
    style Output fill:#4CAF50,color:white</div>


<table>
<thead>
<tr>
<th style="text-align:left">Stage</th>
<th style="text-align:left">Input</th>
<th style="text-align:left">Output</th>
<th style="text-align:left">Key Processing</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">PARSE_SCRIPT</td>
<td style="text-align:left">Raw text</td>
<td style="text-align:left"><code>ParsedScript</code></td>
<td style="text-align:left">Six-format detection, LLM extraction, five-dimension scoring</td>
</tr>
<tr>
<td style="text-align:left">GENERATE_ASSETS</td>
<td style="text-align:left">Structured script + contract</td>
<td style="text-align:left"><code>AssetPlanDocument</code></td>
<td style="text-align:left">Asset specifications, usage scope, optional image generation, backfill manifest</td>
</tr>
<tr>
<td style="text-align:left">SEGMENT_SHOT</td>
<td style="text-align:left"><code>ParsedScript</code></td>
<td style="text-align:left"><code>ShotSequence</code></td>
<td style="text-align:left">Element grouping, shot size determination, duration estimation</td>
</tr>
<tr>
<td style="text-align:left">SPLIT_VIDEO</td>
<td style="text-align:left"><code>ShotSequence</code></td>
<td style="text-align:left"><code>FragmentSequence</code></td>
<td style="text-align:left">Splitting above the threshold, continuity notes</td>
</tr>
<tr>
<td style="text-align:left">CONVERT_PROMPT</td>
<td style="text-align:left"><code>FragmentSequence</code></td>
<td style="text-align:left"><code>AIVideoInstructions</code></td>
<td style="text-align:left">Bilingual prompts, audio prompts, negative prompts, template recall</td>
</tr>
<tr>
<td style="text-align:left">ROUTE_MODEL</td>
<td style="text-align:left"><code>AIVideoInstructions</code> + contract</td>
<td style="text-align:left"><code>RoutePlan</code></td>
<td style="text-align:left">Capability adaptation, rule-based routing, image-to-video first frames, blocking flags</td>
</tr>
<tr>
<td style="text-align:left">AUDIT_QUALITY</td>
<td style="text-align:left"><code>AIVideoInstructions</code> + routing</td>
<td style="text-align:left"><code>QualityAuditReport</code></td>
<td style="text-align:left">11 rules + LLM review, severity-based status, repair conclusion</td>
</tr>
<tr>
<td style="text-align:left">CONTINUITY_CHECK</td>
<td style="text-align:left">Artifacts from each stage + contract</td>
<td style="text-align:left"><code>ContinuityCheckResult</code></td>
<td style="text-align:left">Six base checks + contract anchors/cross-chunk/style drift, signature deduplication, repair by source</td>
</tr>
</tbody>
</table>


<div class="mermaid">sequenceDiagram
    autonumber
    participant User as User
    participant System as Flow Orchestrator
    participant Parser as Script Parsing
    participant Assets as Asset Plan
    participant Splitter as Shot Segmentation
    participant Fragmenter as Fragment Splitting
    participant Converter as Prompt Conversion
    participant Router as Model Routing
    participant Auditor as Quality Audit
    participant Guardian as Continuity Guardian
    User-&gt;&gt;System: Submit script
    System-&gt;&gt;Parser: Parse script
    Parser--&gt;&gt;System: Structured script
    System-&gt;&gt;Assets: Generate asset plan
    Assets--&gt;&gt;System: AssetPlanDocument
    System-&gt;&gt;Splitter: Segment shots
    Splitter--&gt;&gt;System: Shot sequence
    System-&gt;&gt;Fragmenter: Split fragments
    Fragmenter--&gt;&gt;System: Fragment sequence
    System-&gt;&gt;Converter: Generate prompts
    Converter--&gt;&gt;System: Prompt sequence
    System-&gt;&gt;Router: Route target model
    Router--&gt;&gt;System: RoutePlan
    System-&gt;&gt;Auditor: Quality audit
    Auditor--&gt;&gt;System: Audit report
    alt Audit failed
        System--&gt;&gt;Converter: Regenerate with repair parameters
    end
    System-&gt;&gt;Guardian: Continuity check
    Guardian--&gt;&gt;System: Check result
    alt Issues found and fixable
        System--&gt;&gt;Splitter: Return to segmentation/splitting/conversion by source
    end
    System--&gt;&gt;User: Return AI instructions + asset plan + routing result</div>


<p>For decision semantics and the routing table, see <a href="/docs/core-design/architecture">Technical Architecture</a>. Failures inside a node are not thrown as exceptions directly; instead they become an issue list or an error object, and the decision function decides whether to retry, repair, hand off to a human, or abort.</p>

<p>Each node's artifacts are attached uniformly under <code>state.domain</code>, with keys corresponding to stages; fragment IDs start with <code>frag_</code>, and elements without an ID are completed as <code>elem_{场景序号}_{元素序号}</code>. A node reads only upstream artifacts and its own repair parameters, and never modifies the keys of other nodes.</p>

<h2>Script Parsing PARSE_SCRIPT</h2>
<p>Normalizes scripts of any format into a structured intermediate representation, extracting only semantic elements without writing timing information; durations are left entirely to the downstream shot segmentation.</p>


<div class="mermaid">flowchart LR
    subgraph Input
        A[Raw Script Text]
    end
    subgraph Process[Parsing Flow]
        B[Format Detection&lt;br/&gt;Regex Rules] --&gt; C[Match Corresponding System Prompt&lt;br/&gt;Six-format Routing]
        C --&gt; D[LLM Semantic Parsing]
        D --&gt; E[Build Pydantic Models&lt;br/&gt;ID Generation / Field Completion]
        E --&gt; F[Five-dimension Completeness Score]
    end
    subgraph Output
        G[Structured Script&lt;br/&gt;ParsedScript]
    end
    A --&gt; B --&gt; G</div>


<table>
<thead>
<tr>
<th style="text-align:left">Input</th>
<th style="text-align:left">Output</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Raw script text (natural language, standard screenplay, AI storyboard, etc.)</td>
<td style="text-align:left"><code>ParsedScript</code>: <code>metadata</code>, <code>title</code>, <code>characters</code>, <code>scenes</code>, <code>global_metadata</code>, <code>stats</code></td>
</tr>
</tbody>
</table>

<h3>Format Detection</h3>
<p><code>_detect_script_format</code> classifies by priority using regex, and selects the corresponding system prompt once a match is found; if nothing matches, it falls back to the generic prompt without raising an error.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Priority</th>
<th style="text-align:left">Rule</th>
<th style="text-align:left">Result</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">1</td>
<td style="text-align:left"><code>INT.</code> / <code>EXT.</code> / <code>内景</code> / <code>外景</code> / <code>场景N：</code></td>
<td style="text-align:left"><code>STANDARD_SCRIPT</code></td>
</tr>
<tr>
<td style="text-align:left">2</td>
<td style="text-align:left"><code>镜头N</code> / <code>shot N</code> / <code>分镜N</code> / <code>画面描述：</code></td>
<td style="text-align:left"><code>AI_STORYBOARD</code></td>
</tr>
<tr>
<td style="text-align:left">3</td>
<td style="text-align:left"><code>场景：</code> / <code>地点：</code> / <code>时间：</code> / <code>角色：</code></td>
<td style="text-align:left"><code>STRUCTURED_SCENE</code></td>
</tr>
<tr>
<td style="text-align:left">4</td>
<td style="text-align:left"><code>角色：台词</code> lines account for &gt; 70%</td>
<td style="text-align:left"><code>DIALOGUE_ONLY</code></td>
</tr>
<tr>
<td style="text-align:left">5</td>
<td style="text-align:left">Count of periods / exclamation marks / question marks &gt; count of colons / quotation marks</td>
<td style="text-align:left"><code>NATURAL_LANGUAGE</code></td>
</tr>
<tr>
<td style="text-align:left">6</td>
<td style="text-align:left">None of the above match</td>
<td style="text-align:left"><code>MIXED_FORMAT</code></td>
</tr>
</tbody>
</table>

<h3>Quality Evaluation and Validation</h3>
<p><code>_evaluate_completeness</code> produces a five-dimension weighted score: scenes 0.25, characters 0.25, dialogue 0.20, action 0.20, and overall coverage 0.10; it then deducts <code>min(0.2, 问题数 × 0.05)</code>. Element <code>sequence</code> values are aggregated and validated as 1…N; discontinuities only log a Warning without blocking the flow; a missing <code>id</code> is completed as <code>elem_{场景序号}_{元素序号}</code>.</p>

<p>The parsing stage also writes global style anchors and provenance information (<code>style_anchor_provenance</code>) for reuse by the asset plan and prompt conversion. Failure and degradation: when the result is empty or completeness is too low, <code>decide_after_parsing</code> routes back to this node for a retry; when regex detection misses, it falls back to the <code>MIXED_FORMAT</code> generic prompt; there is no backtracking to the original text offsets, so the correctness of <code>sequence</code> depends on the quality of the LLM output.</p>

<h2>Asset Plan GENERATE_ASSETS</h2>
<p>Converts characters, props, and scenes into reusable asset anchor specifications, and by default <strong>only produces a declarative plan</strong> without calling any external text-to-image service; it also accepts asset manifests backfilled by downstream, binding declarative <code>asset_id</code> values to real asset references. For fields, the two integration modes, and the manual editing flow, see <a href="/docs/advanced/asset-handoff">Asset Plan and Handoff</a>.</p>


<div class="mermaid">flowchart LR
    subgraph Input
        A[Structured Script + Consistency Contract]
        B[Optional downstream asset_manifest]
    end
    subgraph Process[Plan Flow]
        C[Character Turnaround Specs&lt;br/&gt;front/side/back] --&gt; E[Prop State Variants&lt;br/&gt;Derived by Fragment Order]
        D[Prop Still Specs] --&gt; E
        F[Scene Anchor Specs] --&gt; E
        E --&gt; G{Asset Manifest Backfilled?}
        G --&gt;|Yes| H[Apply Bindings&lt;br/&gt;asset_ref / Validation]
        G --&gt;|No| I[Keep pending]
        H --&gt; J[Optional Real Image Generation&lt;br/&gt;image.enabled]
        I --&gt; J
    end
    subgraph Output
        K[asset_plan + asset_manifest&lt;br/&gt;+ asset_generation_report]
    end
    A --&gt; C
    B --&gt; H
    J --&gt; K</div>


<table>
<thead>
<tr>
<th style="text-align:left">Asset Type</th>
<th style="text-align:left">ID Prefix</th>
<th style="text-align:left">Content</th>
<th style="text-align:left">Usage Scope</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>character_sheet</code></td>
<td style="text-align:left"><code>char_</code></td>
<td style="text-align:left">Character turnaround with views <code>front</code> / <code>side</code> / <code>back</code>, locking identity</td>
<td style="text-align:left"><code>usage.characters</code></td>
</tr>
<tr>
<td style="text-align:left"><code>prop</code></td>
<td style="text-align:left"><code>prop_</code></td>
<td style="text-align:left">Key prop still, optionally with state variants (e.g. crumpled → balled)</td>
<td style="text-align:left"><code>usage.fragments</code>, <code>usage.scenes</code></td>
</tr>
<tr>
<td style="text-align:left"><code>scene</code></td>
<td style="text-align:left"><code>scene_</code></td>
<td style="text-align:left">Scene anchor still carrying location, time, and lighting</td>
<td style="text-align:left"><code>usage.scenes</code></td>
</tr>
</tbody>
</table>

<table>
<thead>
<tr>
<th style="text-align:left">Status</th>
<th style="text-align:left">Meaning</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>pending</code></td>
<td style="text-align:left">Declared only, waiting for a downstream executor to generate it</td>
</tr>
<tr>
<td style="text-align:left"><code>generated</code></td>
<td style="text-align:left">Generated and persisted; <code>asset_ref</code> is available</td>
</tr>
<tr>
<td style="text-align:left"><code>failed</code></td>
<td style="text-align:left">Generation failed; the reason is written to the report</td>
</tr>
<tr>
<td style="text-align:left"><code>skipped</code></td>
<td style="text-align:left">A usable asset already exists, so duplicate generation is skipped</td>
</tr>
</tbody>
</table>

<p>Each asset is described by an <code>AssetSpec</code>: <code>asset_id</code>, <code>asset_type</code>, <code>owner_name</code>, positive and negative prompts, size, view, usage scope, continuity constraints (<code>identity_lock</code>, <code>preferred_view</code>, suggested seed), and status. The whole plan is serialized as an <code>AssetPlanDocument</code> with <code>schema_version</code>, <code>style_anchor</code>, and the asset list, and written to <code>asset_plan.json</code>.</p>

<p>The <code>AssetGenerationReport</code> records <code>mode</code> (<code>plan</code> / <code>manifest</code> / <code>generated</code>), the provider, totals, success/failure/pending/skipped counts, the number of applied backfills, and errors. Whether or not image generation is enabled, <code>asset_plan.json</code> and <code>asset_generation_report.json</code> are always persisted; asset failures do not block the main flow and are covered by downstream first-frame instructions. Real image generation is off by default (<code>image.default.enabled=false</code>); once enabled, <code>ImageClientExecutionAdapter</code> calls the text-to-image client.</p>

<p>The backfill manifest <code>AssetManifest</code> supports <code>bindings</code> and <code>asset_id_map</code> (downstream renaming map), and is compatible with formats where downstream writes <code>assets</code> directly. A binding contains <code>asset_id</code>, <code>view</code>, <code>asset_ref</code>, <code>model</code>, <code>seed</code>, <code>checksum</code>, <code>revision</code>, and error information; references are format-validated, and invalid references degrade to warnings.</p>

<p>Failure and degradation: when plan generation fails or image generation is not enabled, assets stay <code>pending</code> and segmentation continues; for the same character only the first appearance anchor is kept, and later clothing changes go into <code>outfit_sequence</code>, never overwriting the initial identity traits.</p>

<h2>Shot Segmentation SEGMENT_SHOT</h2>
<p>Divides the element sequence within a scene into visually independent shots, with shot size and duration. Both the LLM and rule-based implementations share the <code>ShotSequence</code> output, selected by <code>ShotSegmenterFactory</code> according to <code>enable_llm</code>.</p>


<div class="mermaid">flowchart LR
    subgraph Input
        A[Structured Script]
    end
    subgraph Process[Segmentation Flow]
        B[Scene Traversal] --&gt; C[Element Sequence Grouping]
        C --&gt; D{Merge Decision}
        D --&gt;|Consecutive Dialogue, Same Character| E[Merge into Current Shot]
        D --&gt;|Consecutive Action, Not Merged by Default| F[Create New Shot]
        D --&gt;|Short Action After Dialogue &lt;3s| E
        E --&gt; G[Shot Type Determination]
        F --&gt; G
        G --&gt; H[Duration Estimator Override]
        H --&gt; I[Enhancer Post-processing]
    end
    subgraph Output
        J[Shot Sequence JSON]
    end
    A --&gt; B --&gt; J</div>


<table>
<thead>
<tr>
<th style="text-align:left">Input</th>
<th style="text-align:left">Output</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Scenes and elements of <code>ParsedScript</code></td>
<td style="text-align:left"><code>ShotSequence</code>: shot <code>id</code>, <code>scene_id</code>, <code>description</code>, <code>start_time</code>, <code>duration</code>, <code>shot_type</code>, <code>main_character</code>, <code>element_ids</code></td>
</tr>
</tbody>
</table>

<h3>Rule Mode</h3>
<table>
<thead>
<tr>
<th style="text-align:left">Decision</th>
<th style="text-align:left">Condition</th>
<th style="text-align:left">Result</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Consecutive dialogue</td>
<td style="text-align:left">Two DIALOGUE elements with the same character</td>
<td style="text-align:left">Merge into the same shot</td>
</tr>
<tr>
<td style="text-align:left">Consecutive action</td>
<td style="text-align:left">Two ACTION elements with the same character</td>
<td style="text-align:left">Not merged by default (<code>merge_consecutive_actions=False</code>)</td>
</tr>
<tr>
<td style="text-align:left">Short action after dialogue</td>
<td style="text-align:left">A DIALOGUE followed immediately by an ACTION shorter than 3.0 seconds</td>
<td style="text-align:left">Merge</td>
</tr>
</tbody>
</table>

<p>Shot size determination: a group containing dialogue → close-up <code>close_up</code>; containing scene description → wide shot <code>wide_shot</code>; otherwise → medium shot <code>medium_shot</code>. The <code>ShotType</code> enum has 13 members in total, and the prompt lists 8 usage scenarios for the LLM to choose from.</p>

<h3>Duration Estimation</h3>
<p>The duration given by the LLM is only a draft; after segmentation completes, <code>estimator_factory.estimate_sequence()</code> overwrites <code>shot.duration</code>. The action estimator starts from a 2.8-second medium-shot baseline, adds description complexity, speed keywords, scene mood, and character traits, then weights the result 0.4 : 0.6 against the <code>ActionDurationEstimatorTool</code> output, and finally clamps it to the shot-size range. <code>DurationEnhancer</code> handles boundary calibration, a minimum of 3.0 seconds for emotional close-ups, ×1.2 for openings/endings, and 0.3-second offsets between consecutive shots of the same type.</p>

<p>After duration estimation, a storyboard self-check runs: whether shot types are uniform, whether adjacent duplicate shots exist, and whether every character is covered by some shot. Character coverage looks not only at <code>main_character</code> but also at the characters owning the elements inside a shot; “voice-only characters” such as voice-over or the other end of a phone call are counted through their dialogue elements and are no longer falsely reported as absent (<code>character_not_in_shots</code>).</p>

<p>Failure and degradation: the estimator is a keyword-and-fixed-coefficient rule set that is not semantically aware; <code>merge_consecutive_actions=False</code> splits consecutive actions into multiple shots; the climax / transition rhythm coefficients in the enhancer are not yet referenced, so currently only opening / ending take effect.</p>

<h2>Fragment Splitting SPLIT_VIDEO</h2>
<p>Divides over-long shots into fragments that respect the per-fragment duration cap, and writes shot-level continuity information into fragment notes.</p>


<div class="mermaid">flowchart LR
    subgraph Input
        A[Shot Sequence]
    end
    subgraph Process[Splitting Flow]
        B[Shot Iteration] --&gt; C{Duration Check}
        C --&gt;|≤ 5.5s threshold| D[Emit as a Single Fragment]
        C --&gt;|&gt; threshold, LLM mode| E[LLM Semantic Split]
        C --&gt;|&gt; threshold, rule mode| F[Even Mathematical Split&lt;br/&gt;Max 3 Fragments]
        E --&gt; G[Validation and Duration Tuning]
        F --&gt; G
        D --&gt; H[Continuity Annotations]
        G --&gt; H
    end
    subgraph Output
        I[Fragment Sequence JSON]
    end
    A --&gt; B --&gt; I</div>


<table>
<thead>
<tr>
<th style="text-align:left">Input</th>
<th style="text-align:left">Output</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>ShotSequence</code></td>
<td style="text-align:left"><code>FragmentSequence</code>: <code>frag_*</code>, <code>shot_id</code>, <code>element_ids</code>, <code>start_time</code>, <code>duration</code>, <code>description</code>, <code>continuity_notes</code></td>
</tr>
</tbody>
</table>

<table>
<thead>
<tr>
<th style="text-align:left">Configuration</th>
<th style="text-align:left">Default</th>
<th style="text-align:left">Effect</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>duration_split_threshold</code></td>
<td style="text-align:left">5.5 seconds</td>
<td style="text-align:left">Splitting triggers only above this, leaving a 0.5-second tolerance</td>
</tr>
<tr>
<td style="text-align:left"><code>max_fragment_duration</code></td>
<td style="text-align:left">5.0 seconds</td>
<td style="text-align:left">Target upper bound for a single fragment</td>
</tr>
<tr>
<td style="text-align:left"><code>min_fragment_duration</code></td>
<td style="text-align:left">1.0 seconds</td>
<td style="text-align:left">The prompt additionally requires no less than 1.5 seconds</td>
</tr>
</tbody>
</table>

<p>Shots of ≤5.5 seconds become fragments directly; longer ones enter LLM semantic splitting, with cut points at the instant an action completes, before a turn, at a gaze shift, or after a dialogue period/ellipsis and at emotional turns. Multi-fragment durations are allocated as “establish 30% → develop 40% → converge 30%”, and dialogue end points are required to align with fragment end points. Rule-based splitting divides evenly by <code>num_segments = min(3, int(时长 / 2.5) + 1)</code>, consuming zero tokens with deterministic output.</p>

<p><code>continuity_notes</code> are written by the splitting node: the rule path includes <code>main_character</code>, <code>location</code> (fixed to <code>场景{scene_id}</code>), <code>main_action</code>, and <code>split_type</code>; the LLM path additionally includes <code>continuity_id</code>, <code>prev_fragment</code>, <code>split_reason</code>, <code>segment_part</code>, <code>continuity_hints</code>, and other fields.</p>

<p>After splitting, suspected duplicates are merged and over-long fragments are re-split, with results written into <code>metadata</code>: <code>dedupe_report.summary</code> counts candidates, merges, re-splits, and truncations, <code>manual_review_required</code> flags whether any human review items exist, and <code>fragment_id_map</code> records fragment IDs before and after renumbering. If a merged fragment still exceeds the limit, it falls back to truncating a single fragment and writes the discarded tail frames into <code>truncation_report</code> (containing <code>dropped_duration_total</code> plus per-fragment <code>fragment_id</code>, <code>dropped_duration</code>, and <code>truncate_reason</code>), so downstream consumers and humans can verify fragment by fragment.</p>

<p>Failure and degradation: when LLM splitting throws an exception, the error is logged and the system automatically degrades to rule-based even splitting. In LLM mode, <code>_should_use_llm_split</code> ends with an unconditional <code>return True</code>, so the branches for complex shots and dialogue keywords are effectively dead code; rule-based even splitting yields at most 3 fragments, so very long shots may still exceed 5.5 seconds; when dedupe merging is infeasible, the tail frames are truncated and must be reviewed against <code>truncation_report</code>.</p>

<h2>Prompt Conversion CONVERT_PROMPT</h2>
<p>Converts the fragment sequence into a prompt package for video and audio models, and recalls reusable templates; model adaptation and routing are left to the next node, and the conversion stage does not rewrite the target model.</p>


<div class="mermaid">flowchart LR
    subgraph Input
        A[Fragment Sequence]
    end
    subgraph Process[Conversion Flow]
        B[Assemble Context&lt;br/&gt;Global Metadata/Scene/Character JSON/Audio Context] --&gt; C[Template Recall&lt;br/&gt;RAG Similarity Filtering]
        C --&gt; D[Inject Repair and History Hints&lt;br/&gt;repair_hint / history_hint]
        D --&gt; E[Single LLM Call&lt;br/&gt;Video + Audio in One Batch]
        E --&gt; F[Bilingual Assembly&lt;br/&gt;English Prompt + Original-language Prompt]
        F --&gt; G[Build AIVideoPrompt&lt;br/&gt;Attach Associated Audio Objects]
    end
    subgraph Output
        H[AI Video Instructions JSON]
    end
    A --&gt; B --&gt; H</div>


<table>
<thead>
<tr>
<th style="text-align:left">Input</th>
<th style="text-align:left">Output</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>FragmentSequence</code>, <code>global_metadata</code>, scene and character information, repair parameters</td>
<td style="text-align:left"><code>AIVideoInstructions</code>: <code>fragments[]</code> (<code>prompt</code>, <code>negative_prompt</code>, <code>audio</code>, <code>duration</code>, <code>model</code>, <code>style</code>), <code>global_settings</code>, <code>execution_suggestions</code></td>
</tr>
</tbody>
</table>

<ul class="lvl-0">
<li class="lvl-2"><p>Bilingual prompts are combined into a single field: <code>combined_prompt = f"{english_prompt}\n\n{original_prompt}"</code>, with English first and the original language after.</p></li>
<li class="lvl-2"><p>The negative prompt comes from the LLM-returned <code>negative_prompt</code>; when it is missing, the default <code>blurry, distorted, low quality, cartoonish, bad anatomy</code> is used.</p></li>
<li class="lvl-2"><p>Audio and video are generated in the same batch: dialogue / narration default to <code>XTTSv2</code>, ambient sound can use <code>AudioLDM_3</code>, and timbres are chained via <code>previous_audio_id</code>.</p></li>
<li class="lvl-2"><p>Template recall is filtered by similarity threshold, Top-K, and maximum injected count; templates from other scripts are reused read-only; matched templates serve as references and are not copied directly.</p></li>
<li class="lvl-2"><p>Fragment durations reuse the splitting results; the conversion stage does not re-estimate them and does not change the fragment count.</p></li>
<li class="lvl-2"><p>Video fragments are completed with a fixed seed: an explicit <code>ShotConfig.video_seed</code> takes precedence; otherwise a value is derived via SHA-256 over the parsed script with <code>metadata</code> / <code>stats</code> removed, guaranteeing the same value for the same script across repeated runs, and it is passed through <code>AIVideoPrompt.seed</code> into the model adaptation parameters.</p></li>
</ul>

<p>Failure and degradation: the conversion stage performs no strict format validation; compliance is left to the downstream audit; if template recall fails, it degrades to generation without templates and does not block the task. <code>AIAudioPrompt</code>'s field is named <code>voice_character</code>, but <code>get_model_specific_config()</code> references a non-existent <code>voice_id</code>, so calling that method raises <code>AttributeError</code>.</p>

<h2>Model Routing ROUTE_MODEL</h2>
<p>Runs “target model adaptation → rule routing → routing plan persistence” independently after prompt generation, decoupling prompt rebuilding from routing decisions. Routing failures do not block the main flow and only log warnings. For the capability table, feature extraction, and fallback strategy, see <a href="/docs/advanced/model-routing">Model Routing</a>; for first-frame construction and scene blocking, see <a href="/docs/advanced/first-frame">First Frame and Image-to-Video</a>.</p>


<div class="mermaid">flowchart LR
    subgraph Input
        A[AI Video Instructions]
        B[Consistency Contract + Asset Plan/Manifest]
    end
    subgraph Process[Routing Flow]
        C[Capability Adaptation&lt;br/&gt;Duration/Shot/Mode] --&gt; D[Image-to-Video First&lt;br/&gt;Attach Asset References and First-frame Instructions]
        D --&gt; E[Rule Matching&lt;br/&gt;priority from high to low]
        E --&gt; F[Backfill Asset usage&lt;br/&gt;Rewrite asset_plan.json]
        F --&gt; G[Gate 1 Check&lt;br/&gt;Block Unusable Fragments]
    end
    subgraph Output
        H[RoutePlan + AdaptedPromptPackage]
    end
    A --&gt; C
    B --&gt; D
    G --&gt; H</div>


<table>
<thead>
<tr>
<th style="text-align:left">Priority</th>
<th style="text-align:left">Rule</th>
<th style="text-align:left">Condition</th>
<th style="text-align:left">Target Model</th>
<th style="text-align:left">Mode</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">100</td>
<td style="text-align:left"><code>critical_text</code></td>
<td style="text-align:left"><code>has_critical_text</code></td>
<td style="text-align:left"><code>kling_3</code></td>
<td style="text-align:left"><code>image_to_video</code></td>
</tr>
<tr>
<td style="text-align:left">90</td>
<td style="text-align:left"><code>high_consistency</code></td>
<td style="text-align:left"><code>character_consistency_need=high</code></td>
<td style="text-align:left"><code>kling_3</code></td>
<td style="text-align:left"><code>image_to_video</code></td>
</tr>
<tr>
<td style="text-align:left">80</td>
<td style="text-align:left"><code>complex_motion</code></td>
<td style="text-align:left"><code>motion_complexity=high</code></td>
<td style="text-align:left"><code>sora_2</code></td>
<td style="text-align:left"><code>text_to_video</code></td>
</tr>
<tr>
<td style="text-align:left">70</td>
<td style="text-align:left"><code>anime_style</code></td>
<td style="text-align:left"><code>style_bias=anime</code></td>
<td style="text-align:left"><code>kling_3</code></td>
<td style="text-align:left"><code>text_to_video</code></td>
</tr>
<tr>
<td style="text-align:left">60</td>
<td style="text-align:left"><code>cinematic_long_take</code></td>
<td style="text-align:left"><code>style_bias=cinematic</code> and <code>min_duration=8.0</code></td>
<td style="text-align:left"><code>runway_gen4</code></td>
<td style="text-align:left"><code>text_to_video</code></td>
</tr>
</tbody>
</table>

<p>When no rule matches, <code>routing.default_model</code> is used (default <code>kling_3</code>); unregistered models are skipped. When the target model's maximum duration is shorter than the fragment duration, it falls back by “duration cap ≥ fragment duration with the highest consistency”. The capability registry currently includes <code>runway_gen4</code>, <code>kling_3</code>, <code>luma_dream</code>, <code>sora_2</code>, and <code>pika_2</code>, recording maximum duration, image-to-video support, camera control, consistency, and style bias.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Input</th>
<th style="text-align:left">Output</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>AIVideoInstructions</code>, <code>GlobalConsistencyContract</code>, <code>asset_plan</code>, <code>asset_manifest</code></td>
<td style="text-align:left"><code>RoutePlan</code>: <code>source_model</code>, <code>decisions[]</code>, <code>adapted_packages[]</code>, <code>warnings</code>, <code>blocked_fragments</code></td>
</tr>
</tbody>
</table>

<ul class="lvl-0">
<li class="lvl-2"><p>Image-to-video first: fragments that can resolve a first-frame reference from the asset manifest are first attached with <code>asset_ref</code>, <code>image_prompt</code>, and first-frame instructions, after which rules override the target model and mode.</p></li>
<li class="lvl-2"><p>Adaptation packages keep the original prompt, negative prompt, duration, style, and camera controls, and append target-model parameters; <code>OVERRIDABLE_FIELDS</code> allows overriding prompts and parameters, but asset identity fields cannot be overridden.</p></li>
<li class="lvl-2"><p>After routing, asset <code>usage</code> is backfilled and <code>asset_plan.json</code> and <code>prompt_converter_result.json</code> are rewritten, keeping the usage scope consistent across both plans.</p></li>
<li class="lvl-2"><p>The Gate 1 check writes structural/logical problems into <code>plan.warnings</code>; fragments whose scene anchoring cannot be uniquely matched or whose status is <code>needs_manual_fix</code> enter <code>blocked_fragments</code> and do not join the downstream render queue.</p></li>
<li class="lvl-2"><p>For character assets with insufficient key clothing information, the referencing fragments automatically add silhouette/back-view degradation constraints, and <code>degraded_assets</code> is recorded.</p></li>
</ul>

<p>Failure and degradation: if routing throws an exception, <code>route_plan</code> is left empty, the decision layer logs a warning and continues to audit; the capability registry is static data, so new models require extending the registry and redeploying.</p>

<h2>Quality Audit AUDIT_QUALITY</h2>
<p>Runs the final programmatic check over the prompt package: 11 hard rules, severity-based status determination, and pass-rate scoring, merged with an in-depth LLM review to produce one of three outcomes—release, repair, or human. The rule-based implementation is <code>RuleQualityAuditor</code>.</p>


<div class="mermaid">flowchart TD
    A[AI Instruction Sequence + Routing Results] --&gt; B[Run 11 Checks One by One]
    B --&gt; C[Record Violations&lt;br/&gt;Determine Status by Severity]
    C --&gt; D[Merge LLM Review Report]
    D --&gt; E{Severity Rules}
    E --&gt;|Has ERROR| F[FAILED]
    E --&gt;|Has CRITICAL| G[CRITICAL_ISSUES Retry/Human]
    E --&gt;|≥2 MAJOR or MAJOR+2 MODERATE| H[MAJOR_ISSUES Repair]
    E --&gt;|Has MODERATE| I[MODERATE_ISSUES Repair]
    E --&gt;|Has WARNING or pass rate &lt;90%| J[MINOR_ISSUES]
    E --&gt;|All Clear| K[PASSED Released]</div>


<table>
<thead>
<tr>
<th style="text-align:left">Input</th>
<th style="text-align:left">Output</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>AIVideoInstructions</code>, <code>route_plan</code>, asset plan</td>
<td style="text-align:left"><code>QualityAuditReport</code>: <code>status</code>, <code>checks[]</code>, <code>violations[]</code>, <code>stats</code> (<code>pass_rate</code>, <code>failed_check_names</code>), <code>score</code> / <code>detection_score</code>, <code>post_repair_score</code>, <code>conclusion</code>, <code>suggestions</code></td>
</tr>
</tbody>
</table>

<table>
<thead>
<tr>
<th style="text-align:left">Check</th>
<th style="text-align:left">Condition</th>
<th style="text-align:left">Severity</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Fragment duration (upper bound)</td>
<td style="text-align:left">Duration &gt; 5.5 seconds</td>
<td style="text-align:left">ERROR</td>
</tr>
<tr>
<td style="text-align:left">Fragment duration (lower bound)</td>
<td style="text-align:left">Duration &lt; 1.0 seconds</td>
<td style="text-align:left">WARNING</td>
</tr>
<tr>
<td style="text-align:left">Prompt content</td>
<td style="text-align:left">Prompt is empty</td>
<td style="text-align:left">ERROR (<code>PROMPT_EMPTY</code>)</td>
</tr>
<tr>
<td style="text-align:left">Prompt length</td>
<td style="text-align:left">Exceeds <code>max_prompt_length</code> or falls below <code>min_prompt_length</code></td>
<td style="text-align:left">WARNING</td>
</tr>
<tr>
<td style="text-align:left">Fragment count</td>
<td style="text-align:left">No fragments at all</td>
<td style="text-align:left">ERROR (<code>FRAGMENT_MISSING</code>)</td>
</tr>
<tr>
<td style="text-align:left">Model support</td>
<td style="text-align:left">The model name cannot be recognized via the capability registry's <code>parse_model_name</code> / <code>get_capability</code></td>
<td style="text-align:left">WARNING (registered models such as <code>kling_3</code> and <code>runway_gen4</code> are no longer misjudged)</td>
</tr>
<tr>
<td style="text-align:left">Appearance anchor contamination</td>
<td style="text-align:left">The prompt contains appearance descriptions outside the asset anchor, or the anchor is missing</td>
<td style="text-align:left">MAJOR (with <code>asset_id</code>)</td>
</tr>
<tr>
<td style="text-align:left">Contract violation</td>
<td style="text-align:left">A character, scene, or prop violates the consistency contract</td>
<td style="text-align:left">MAJOR</td>
</tr>
<tr>
<td style="text-align:left">Shot size consistency</td>
<td style="text-align:left">The prompt's shot size does not match the shot's <code>shot_type</code></td>
<td style="text-align:left">WARNING</td>
</tr>
<tr>
<td style="text-align:left">Camera movement consistency</td>
<td style="text-align:left">The prompt's camera movement does not match the control fields</td>
<td style="text-align:left">WARNING</td>
</tr>
<tr>
<td style="text-align:left">Style and lighting conflict</td>
<td style="text-align:left">Style and lighting descriptions conflict with each other</td>
<td style="text-align:left">WARNING</td>
</tr>
<tr>
<td style="text-align:left">Asset usage</td>
<td style="text-align:left">A fragment uses an unplanned asset, or a required asset is missing</td>
<td style="text-align:left">MAJOR (with <code>fragment_id</code> / <code>asset_id</code>)</td>
</tr>
</tbody>
</table>

<p>Status is determined by severity rules in the following order of precedence: any ERROR → <code>FAILED</code>; any CRITICAL → <code>CRITICAL_ISSUES</code>; ≥2 MAJOR or MAJOR plus 2 MODERATE → <code>MAJOR_ISSUES</code>; any MODERATE → <code>MODERATE_ISSUES</code>; any WARNING or a check pass rate &lt;90% → <code>MINOR_ISSUES</code>; all clear → <code>PASSED</code>.</p>

<p>The score is “check pass rate minus violation deductions”: starting from <code>passed_checks / total_checks</code> as the base score (0–1), deduct 1% per INFO, 5% per WARNING, 15% per MODERATE, 30% per MAJOR, 50% per CRITICAL, and 100% per ERROR, capped by count (at most 5 INFO/WARNING entries, at most 3 of the others), with a floor of 0; multiply by 100 and write the result to <code>score</code> and <code>detection_score</code>. The conclusion text lists both the warning count and the names of failed checks (<code>failed_check_names</code>), avoiding the contradictory “0 warning issues” description on a failing result.</p>

<p>Decision mapping: <code>PASSED</code> → SUCCESS; <code>MINOR_ISSUES</code> with ≤3 violations → VALID, otherwise repair; <code>MODERATE_ISSUES</code> / <code>MAJOR_ISSUES</code> → back to CONVERT_PROMPT; <code>CRITICAL_ISSUES</code> → retry or hand off to a human; <code>FAILED</code> with a score ≥80 is still released as VALID, and ≥60 with retries available is retried. If all moderate issues fall under <code>requires_manual_fix</code> (no automatic strategy), a warning is logged and execution continues instead of repairing repeatedly until the loop limit is hit.</p>

<p>Violations in the report are converted into repair parameters keyed by <code>PipelineNode</code> and written to <code>state.domain.repair_params</code>; the next CONVERT_PROMPT round reads only its own keys, and <code>clear_repair_params()</code> can be called to clean up after a successful application. After repair, <code>repair_issue_count</code> and <code>repair_action_count</code> are reported separately, and <code>repair_status</code> takes <code>repaired</code> / <code>partial</code> / <code>manual_required</code> / <code>no_action_taken</code>; only repair actions that were actually executed update <code>post_repair_score</code> through rule re-checks, otherwise it stays equal to <code>detection_score</code>. A failure of the in-depth LLM review does not block the rule-based audit conclusion.</p>

<p>Failure and degradation: 5.5 seconds serves both as the splitting trigger threshold and as the audit red line, so a missed split is reported directly as an ERROR here; rule checks only cover verifiable right-or-wrong issues, so compliant but mediocre prompts can still pass. The model support check uses the capability registry, so registered models such as <code>kling_3</code> and <code>runway_gen4</code> are no longer misjudged. The rule-based audit does not call the model, so duration, empty-value, and structural conclusions are still available when the LLM is unavailable.</p>

<h2>Continuity Guardian CONTINUITY_CHECK</h2>
<p>Checks six categories of issues across stages—character, scene, action, style, time, and prop—and layers contract-level checks on top. The base implementation is keyword- and numeric-rule based (<code>ContinuityGuardianChecker</code>), and the main-chain entry point <code>check_with_contract</code> additionally appends structured anchors, cross-chunk validation for long scripts, and style drift detection; it is not an LLM semantic review. The results drive upstream repairs.</p>


<div class="mermaid">flowchart LR
    subgraph Input
        A[Parse/Segment/Split/Instructions&lt;br/&gt;Artifacts from Each Stage + Contract]
    end
    subgraph Process[Six Base Checks]
        B[Character Continuity&lt;br/&gt;Presence Comparison + Appearance/Color] --&gt; C[Scene Continuity&lt;br/&gt;Jump Ratio]
        C --&gt; D[Action Continuity&lt;br/&gt;Adjacent Actions of the Same Character]
        D --&gt; E[Style Continuity&lt;br/&gt;Number of Distinct Styles]
        E --&gt; F[Time Continuity&lt;br/&gt;Start/End Time Delta]
        F --&gt; G[Prop Continuity&lt;br/&gt;Held/Released]
    end
    subgraph Contract[Contract-level Overlay]
        K[Character Absence / Scene Characters] --&gt; L[Structured Anchors]
        L --&gt; M[Cross-chunk Validation]
        M --&gt; N[Style Drift Detection]
    end
    subgraph Dedup[Post-processing]
        H[Signature Deduplication] --&gt; I[Description Truncation at 500 Characters]
    end
    subgraph Output
        J[Issue List&lt;br/&gt;with Severity + Source Stage + Auto-fixable Flag]
        O[State Snapshot&lt;br/&gt;snapshot_id / fragment_count]
    end
    A --&gt; B --&gt; K
    N --&gt; H --&gt; J
    A --&gt; O</div>


<table>
<thead>
<tr>
<th style="text-align:left">Input</th>
<th style="text-align:left">Output</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>parsed_script</code>, <code>shot_sequence</code>, <code>fragment_sequence</code>, <code>instructions</code> (checked if present, skipped otherwise)</td>
<td style="text-align:left"><code>ContinuityCheckResult</code>: issue type, severity, <code>fragment_id</code>, <code>source_stage</code>, <code>auto_fixable</code>, <code>suggestion</code></td>
</tr>
</tbody>
</table>

<table>
<thead>
<tr>
<th style="text-align:left">Check</th>
<th style="text-align:left">Method</th>
<th style="text-align:left">Trigger and Severity</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Character</td>
<td style="text-align:left">Character presence comparison (including voice-over/voice-only characters attributed via dialogue elements); clothing words and color changes</td>
<td style="text-align:left">Dialogue without a shot→<code>CHARACTER_MISSING</code> (MAJOR); appearance/color change→<code>CHARACTER_APPEARANCE_CHANGE</code> / <code>COLOR_INCONSISTENT</code> (WARNING)</td>
</tr>
<tr>
<td style="text-align:left">Scene</td>
<td style="text-align:left">Adjacent shots change <code>scene_id</code>; the jump ratio is measured; transition shots, same-shot-size cut points, and inherent switches already subjected to repair are not reported again</td>
<td style="text-align:left">Single jump→<code>SCENE_JUMP</code> (WARNING); ratio &gt;30%→<code>SCENE_TOO_FREQUENT</code> (MODERATE)</td>
</tr>
<tr>
<td style="text-align:left">Action</td>
<td style="text-align:left">Action word list (walk/run/jump/turn/sit/stand/pick up/put down) tracked per character; only adjacent shots with the same main character are compared</td>
<td style="text-align:left">Adjacent action word change for the same character→<code>ACTION_BREAK</code> (MODERATE, no automatic repair)</td>
</tr>
<tr>
<td style="text-align:left">Style</td>
<td style="text-align:left">Number of distinct deduplicated values of <code>AIVideoPrompt.style</code></td>
<td style="text-align:left">Distinct count &gt;2→<code>STYLE_INCONSISTENT</code> (MODERATE)</td>
</tr>
<tr>
<td style="text-align:left">Time</td>
<td style="text-align:left">Difference between a fragment's <code>start_time</code> and the previous fragment's “start + duration”</td>
<td style="text-align:left">Positive delta &gt;0.1 seconds→<code>TIME_GAP</code> (MAJOR); negative delta→<code>TIME_OVERLAP</code> (ERROR)</td>
</tr>
<tr>
<td style="text-align:left">Prop</td>
<td style="text-align:left">Holding state tracked per element; cleared after put down/hand over/knock over/take off; props mentioned only in dialogue are treated as topics and do not count as held</td>
<td style="text-align:left">Held prop changes→<code>PROP_CHANGE</code> (WARNING, no automatic repair)</td>
</tr>
</tbody>
</table>

<p>On top of the six base checks, <code>check_with_contract</code> layers contract-level validation: long-term character absence (structural, not auto-fixable), scene-character consistency (the contract's <code>characters_in_scene</code> compared against the shot's actual characters), comparison against the character appearance / scene / style <code>ContinuityAnchor</code> values generated by <code>build_anchors_from_contract</code>, and long-script chunk transition checks by <code>CrossChunkValidator</code>. The workflow then calls <code>PromptStyleGuardian.detect_style_drift</code>: keyword overlap &lt;0.3 is judged style drift (MODERATE), and &lt;0.6 triggers a warning (WARNING).</p>

<p>Before each check round, <code>take_snapshot</code> runs; the snapshot records character appearance and current fragment progress, and writes back the <code>snapshot_id</code>, timestamp, and cumulative snapshot count through <code>check_result.metadata.snapshot</code>; <code>StateTimeline.get_snapshot_at_time</code> returns the temporally closest snapshot, and <code>get_latest_snapshot</code> returns the newest one. Snapshots are used for observation and backtracking, not for driving state rollback.</p>

<p>Pass criteria: any CRITICAL, or more than 3 MAJOR issues, results in <code>passed=False</code>; other severity levels do not change the conclusion. An issue signature consists of “type + fragment + scene + severity + location + first 100 characters of the description”, so the same issue at the same location is reported only once; descriptions longer than 500 characters are truncated.</p>

<p>Repair backflow: the node writes fixable issues into <code>domain.repair_params</code> and sets <code>needs_continuity_repair</code> along with the source stage; the decision function returns the corresponding stage node name based on this, routing back to parsing, segmentation, splitting, or conversion. Repair runs at most 3 rounds (<code>max_continuity_retries</code>); when rounds are exhausted or an issue's source cannot be located, control hands off to a human.</p>

<p>Failure and degradation: the word-list approach treats “pick up phone → hold phone” as a prop change, and “turn head” is not in the action word list; when context is missing, the corresponding check is skipped entirely. Checks perform only word-list and numeric judgments without understanding semantics, so they are good at catching explicit drift but cannot judge metaphorical or narrative coherence.</p>

<p>Limitations are grouped by node; for cross-node routing and counting issues, see “Current Limitations” in <a href="/docs/core-design/architecture">Technical Architecture</a>.</p>

<h2>Node-level Limitations</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Node</th>
<th style="text-align:left">Limitation</th>
<th style="text-align:left">Impact</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">PARSE_SCRIPT</td>
<td style="text-align:left">Only validates <code>sequence</code> continuity; no backtracking to original offsets</td>
<td style="text-align:left">Ordering correctness depends on the LLM</td>
</tr>
<tr>
<td style="text-align:left">GENERATE_ASSETS</td>
<td style="text-align:left">Declares a plan only by default; real image generation is off by default</td>
<td style="text-align:left">Asset <code>asset_ref</code> requires downstream backfill</td>
</tr>
<tr>
<td style="text-align:left">SEGMENT_SHOT</td>
<td style="text-align:left">Duration estimation is based on keywords and fixed coefficients</td>
<td style="text-align:left">Larger errors on semantically subtle descriptions</td>
</tr>
<tr>
<td style="text-align:left">SPLIT_VIDEO</td>
<td style="text-align:left">Rule-based even splitting yields at most 3 fragments; LLM failure degrades immediately</td>
<td style="text-align:left">Very long shots may still exceed 5.5 seconds</td>
</tr>
<tr>
<td style="text-align:left">CONVERT_PROMPT</td>
<td style="text-align:left">The audio model's <code>voice_id</code> field reference does not exist</td>
<td style="text-align:left">Calling the audio model config method raises an exception</td>
</tr>
<tr>
<td style="text-align:left">ROUTE_MODEL</td>
<td style="text-align:left">The capability registry is static data; routing failures do not block</td>
<td style="text-align:left">New models require code changes; failures yield no routing result</td>
</tr>
<tr>
<td style="text-align:left">CONTINUITY_CHECK</td>
<td style="text-align:left">Word lists and numeric rules; limited semantic judgment</td>
<td style="text-align:left">Implicit drift may be missed</td>
</tr>
</tbody>
</table>

<p>For cross-fragment consistency mechanisms, see <a href="/docs/core-design/consistency">Consistency Strategy</a>; for each node's implementation entry points and test cases, see the <a href="https://github.com/neopen/story-shot-agent">GitHub repository</a>.</p>
