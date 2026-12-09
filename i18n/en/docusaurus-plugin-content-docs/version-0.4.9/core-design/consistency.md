---
title: "Consistency Strategy"
sidebar_label: "Consistency Strategy"
description: "How PenShot reduces cross-fragment drift in characters, scenes, actions, and style through the consistency contract, global metadata, asset anchors, prompt constraints, six base rule checks, contract-level structured anchors and cross-chunk validation, style drift detection, state snapshots, and fixed video seeds."
keywords: ["consistency strategy","consistency contract","character consistency","scene coherence","asset anchors","prompt constraints","vector retrieval","repair loop","storyboard"]
---

<p>PenShot's consistency is guaranteed jointly by several channels already wired into the main chain: the global consistency contract, appearance and asset anchors, continuity notes, prompt constraints, six base rule checks plus the repair loop, contract-level structured anchors and cross-chunk validation, style drift detection, fixed video seeds, and cross-script template recall. State snapshots are connected to the main chain and serve observation and time-based backtracking; they do not perform rollback.</p>

<p>All of these channels operate inside the main chain without introducing extra generative models: the contract, anchors, and notes are structured pass-through data, rule checks are deterministic judgments, style drift is estimated via keyword overlap, and retrieval only reads an existing vector store. The marginal cost of consistency assurance is therefore mainly prompt length rather than additional inference calls.</p>

<h2>Strategy Composition</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Channel</th>
<th style="text-align:left">Implementation Location</th>
<th style="text-align:left">Effect</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Global consistency contract</td>
<td style="text-align:left">Built by PARSE_SCRIPT, consumed by assets / audit / routing</td>
<td style="text-align:left">Records characters, scenes, styles, and asset anchors as the cross-stage source of truth</td>
</tr>
<tr>
<td style="text-align:left">Appearance and asset anchors</td>
<td style="text-align:left">GENERATE_ASSETS, ROUTE_MODEL</td>
<td style="text-align:left">Locks character appearance, outfit sequences, and first-frame asset references</td>
</tr>
<tr>
<td style="text-align:left">Global metadata</td>
<td style="text-align:left">PARSE_SCRIPT → CONVERT_PROMPT</td>
<td style="text-align:left">Passes props, clothing, locations, and sound across scenes</td>
</tr>
<tr>
<td style="text-align:left">Continuity notes</td>
<td style="text-align:left">Written by SPLIT_VIDEO into <code>continuity_notes</code></td>
<td style="text-align:left">Record a fragment's main character, location, action, and split reason</td>
</tr>
<tr>
<td style="text-align:left">Rule checks and repair</td>
<td style="text-align:left">AUDIT_QUALITY, CONTINUITY_CHECK</td>
<td style="text-align:left">Detect violations, generate repair parameters, and route back by source stage</td>
</tr>
<tr>
<td style="text-align:left">Structured anchors and cross-chunk validation</td>
<td style="text-align:left">CONTINUITY_CHECK, <code>check_with_contract</code></td>
<td style="text-align:left">Contracts are converted into <code>ContinuityAnchor</code>; long scripts get inter-chunk transition checks</td>
</tr>
<tr>
<td style="text-align:left">Style drift detection</td>
<td style="text-align:left"><code>PromptStyleGuardian</code></td>
<td style="text-align:left">Identifies fragments whose style deviates from the global profile via keyword overlap</td>
</tr>
<tr>
<td style="text-align:left">State snapshot</td>
<td style="text-align:left"><code>take_snapshot</code> / <code>StateTimeline</code></td>
<td style="text-align:left">Records character appearance and fragment progress for observation and time-based backtracking</td>
</tr>
<tr>
<td style="text-align:left">Retrieval augmentation</td>
<td style="text-align:left">Template recall (RAG)</td>
<td style="text-align:left">Reuses active templates from this script and other scripts</td>
</tr>
<tr>
<td style="text-align:left">Fixed video seed</td>
<td style="text-align:left"><code>AIVideoPrompt.seed</code>, <code>ShotConfig.video_seed</code></td>
<td style="text-align:left">Completes all fragments with a stable seed, with explicit configuration taking precedence</td>
</tr>
</tbody>
</table>


<div class="mermaid">flowchart LR
    subgraph Parse[Script Parsing Node]
        P1[Extract global_metadata&lt;br/&gt;character_outfits / key_props / key_locations]
        P2[Build GlobalConsistencyContract&lt;br/&gt;Characters/Scenes/Style/Assets]
        P3[Query Script Knowledge Base&lt;br/&gt;ScriptKnowledgeBase]
    end
    subgraph Assets[Asset Plan Node]
        AS1[Character Turnarounds / Prop Stills / Scene Anchors]
        AS2[Apply asset_manifest Backfill]
        AS3[Appearance Anchors and Outfit Sequence]
    end
    subgraph Split[Fragment Splitting Node]
        F1[Write continuity_notes&lt;br/&gt;main_character / location / main_action]
    end
    subgraph Convert[Prompt Conversion Node]
        C1[Assemble Whole-script Context]
        C2[Consume Repair Parameters]
        C3[Recall Successful Prompt Templates]
        C4[Complete Fixed Video seed]
    end
    subgraph Route[Model Routing Node]
        R1[Attach First-frame Asset References]
        R2[Backfill Asset usage]
        R3[Block Unusable Fragments]
    end
    subgraph Audit[Quality Audit Node]
        A1[11 Rules + LLM Review]
        A2[Determine Status by Severity + Repair Parameters]
    end
    subgraph Continuity[Continuity Guardian Node]
        G1[Six Base Checks]
        G2[Contract Anchors / Cross-chunk / Style Drift]
        G3[Snapshot Recording + Repair Routing by Source]
    end
    Parse --&gt; Assets --&gt; Split --&gt; Convert --&gt; Route --&gt; Audit --&gt; Continuity</div>


<h2>Global Consistency Contract</h2>
<p>While extracting the script, the parsing node also builds a <code>GlobalConsistencyContract</code> and attaches it to <code>state.domain.contract</code>; downstream stages only read or append to it and never roll back confirmed facts.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Field</th>
<th style="text-align:left">Content</th>
<th style="text-align:left">Consumer</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>characters</code></td>
<td style="text-align:left">First/last scene of each character, appearance list, appearance anchors, outfit sequence, held props</td>
<td style="text-align:left">Asset plan, prompts, audit, continuity anchors</td>
</tr>
<tr>
<td style="text-align:left"><code>scenes</code></td>
<td style="text-align:left">Location, time, weather, scene characters, prop states</td>
<td style="text-align:left">Scene anchors, continuity checks</td>
</tr>
<tr>
<td style="text-align:left"><code>style_anchor</code></td>
<td style="text-align:left">Global style anchor</td>
<td style="text-align:left">Asset prompts, conversion templates, style guardian</td>
</tr>
<tr>
<td style="text-align:left"><code>style_anchor_provenance</code></td>
<td style="text-align:left">Style source fields, candidate entries, and conflict-discarded items</td>
<td style="text-align:left">Style provenance and audit</td>
</tr>
<tr>
<td style="text-align:left"><code>assets</code></td>
<td style="text-align:left"><code>AssetContract</code>: asset type, owner, <code>asset_ref</code>, status</td>
<td style="text-align:left">Routing, audit, downstream handoff</td>
</tr>
<tr>
<td style="text-align:left"><code>version</code> / <code>history</code></td>
<td style="text-align:left">Contract version and change history</td>
<td style="text-align:left">Backtracking and debugging</td>
</tr>
</tbody>
</table>

<p>Appearance anchors follow “first value wins”: the first value that appears for a field is locked, and later descriptions only fill in missing fields without overriding confirmed values, ensuring the anchor stays identical across all fragments. Clothing changes do not overwrite identity traits but instead go into the character's <code>outfit_sequence</code>.</p>

<h2>Asset Anchors and Backfill</h2>
<p>The asset plan converts the characters, props, and scenes in the contract into reusable visual anchors, and by default only declares specifications; after downstream backfills real references through <code>asset_manifest</code>, the routing node attaches the first-frame asset to the fragment.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Mechanism</th>
<th style="text-align:left">Behavior</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Character turnaround</td>
<td style="text-align:left"><code>front</code> / <code>side</code> / <code>back</code> three views, <code>identity_lock=true</code>, front view preferred</td>
</tr>
<tr>
<td style="text-align:left">Prop state variants</td>
<td style="text-align:left">States of the same prop are derived in fragment order (e.g. crumpled → balled) and recorded in <code>state_variants</code></td>
</tr>
<tr>
<td style="text-align:left">Usage scope</td>
<td style="text-align:left"><code>usage.characters</code> / <code>scenes</code> / <code>fragments</code>, backfilled jointly by the asset plan and routing</td>
</tr>
<tr>
<td style="text-align:left">Backfill bindings</td>
<td style="text-align:left"><code>bindings</code> + <code>asset_id_map</code>, binding declarative IDs to downstream real references</td>
</tr>
<tr>
<td style="text-align:left">Non-overridable fields</td>
<td style="text-align:left"><code>OVERRIDABLE_FIELDS</code> allows changing prompts and parameters, but asset identity fields cannot be changed</td>
</tr>
</tbody>
</table>

<p>The audit treats “using an unplanned asset”, “missing a required asset”, and “appearance anchor contamination” as independent violations, with issues carrying <code>asset_id</code> or <code>fragment_id</code> so they can be traced directly to an asset or fragment. When the routing stage finds that a scene anchoring cannot be uniquely matched, the fragment enters <code>blocked_fragments</code> and does not join the downstream render queue.</p>

<p>For how the asset plan is handed off downstream and how real references are backfilled, see <a href="/docs/advanced/asset-handoff">Asset Plan and Handoff</a>; for first-frame references and scene anchoring rules, see <a href="/docs/advanced/first-frame">First Frame and Image-to-Video</a>; for model selection, see <a href="/docs/advanced/model-routing">Model Routing</a>.</p>

<h2>Global Metadata and Continuity Anchors</h2>
<p>The parsing node extracts <code>global_metadata</code> from the whole script; it is the source of truth for cross-scene consistency, and downstream stages read it without modifying it.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Field</th>
<th style="text-align:left">Content</th>
<th style="text-align:left">Consumer</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>key_props</code></td>
<td style="text-align:left">Key props with their <code>appears_in</code> scene list and importance</td>
<td style="text-align:left">The prompt section “Key Props in This Scene”, prop assets</td>
</tr>
<tr>
<td style="text-align:left"><code>character_outfits</code></td>
<td style="text-align:left">Characters' clothing, hairstyle, and accessories per scene</td>
<td style="text-align:left">The prompt section “Character Outfit Requirements”, outfit backfill</td>
</tr>
<tr>
<td style="text-align:left"><code>key_locations</code></td>
<td style="text-align:left">Location names, <code>appears_in</code>, visual features</td>
<td style="text-align:left">The prompt section “Location of This Scene”, scene anchors</td>
</tr>
<tr>
<td style="text-align:left"><code>continuity_notes</code></td>
<td style="text-align:left">Whole-script continuity reminders</td>
<td style="text-align:left">The prompt section “Continuity Requirements”</td>
</tr>
<tr>
<td style="text-align:left"><code>audio_atmosphere</code></td>
<td style="text-align:left">Overall audio atmosphere</td>
<td style="text-align:left">Audio prompts</td>
</tr>
<tr>
<td style="text-align:left"><code>recurring_sounds</code></td>
<td style="text-align:left">Recurring ambient sounds and sound effects</td>
<td style="text-align:left">Audio prompts</td>
</tr>
</tbody>
</table>

<p>Fragment-level notes are generated by the splitting node, and the rule path and the LLM path use different fields:</p>

<table>
<thead>
<tr>
<th style="text-align:left">Path</th>
<th style="text-align:left">Fields</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Rule-based splitting</td>
<td style="text-align:left"><code>main_character</code>, <code>location</code> (fixed to <code>场景{scene_id}</code>), <code>main_action</code>, <code>split_type</code></td>
</tr>
<tr>
<td style="text-align:left">LLM splitting</td>
<td style="text-align:left">Additionally includes <code>continuity_id</code>, <code>prev_fragment</code>, <code>split_reason</code>, <code>segment_part</code>, <code>continuity_hints</code></td>
</tr>
</tbody>
</table>

<h2>Prompt Constraints</h2>
<p>The conversion node injects four blocks of context into each fragment prompt, all sourced from <code>global_metadata</code> and the fragment's <code>continuity_notes</code>.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Section</th>
<th style="text-align:left">Generation Rule</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">【Key Props in This Scene】</td>
<td style="text-align:left">Filter by <code>appears_in</code> for the current scene; if nothing matches, fall back to all props, with important props marked</td>
</tr>
<tr>
<td style="text-align:left">【Character Outfit Requirements】</td>
<td style="text-align:left">Output all character outfits in full, without trimming by scene</td>
</tr>
<tr>
<td style="text-align:left">【Location of This Scene】</td>
<td style="text-align:left">Filter by <code>appears_in</code>; if nothing matches, fall back to all locations</td>
</tr>
<tr>
<td style="text-align:left">【Special Note: Continuity Requirements】</td>
<td style="text-align:left">Concatenate the fragment's <code>continuity_notes</code> verbatim, without semantic rewriting</td>
</tr>
</tbody>
</table>

<p>The four blocks are placed into the 【Whole-script Context】 section of the template, and the generation instructions append 【Important Constraints】: character appearance, props, and scenes must stay consistent with the context. When they conflict, the context wins rather than the model's free improvisation. Scene filtering relies on <code>appears_in</code>; when that field is missing or nothing matches, the section falls back to the full list—better to provide more context than to omit a constraint.</p>

<h2>Six Base Checks</h2>
<p>The continuity guardian node first runs six checks driven mainly by keywords and numeric rules and does not call the LLM; contract-level checks are layered on top.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Dimension</th>
<th style="text-align:left">Judgment</th>
<th style="text-align:left">Violation Type</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Character</td>
<td style="text-align:left">Whether characters with dialogue have shots (including voice-over/voice-only characters attributed via dialogue elements); whether clothing words and colors drift</td>
<td style="text-align:left"><code>CHARACTER_MISSING</code> (MAJOR), <code>CHARACTER_APPEARANCE_CHANGE</code> / <code>COLOR_INCONSISTENT</code> (WARNING)</td>
</tr>
<tr>
<td style="text-align:left">Scene</td>
<td style="text-align:left">Adjacent shots' <code>scene_id</code> jumps and their ratio; transition shots, same-shot-size cut points, and inherent switches already subjected to repair are not reported again</td>
<td style="text-align:left"><code>SCENE_JUMP</code> (WARNING), <code>SCENE_TOO_FREQUENT</code> (&gt;30%, MODERATE)</td>
</tr>
<tr>
<td style="text-align:left">Action</td>
<td style="text-align:left">walk/run/jump/turn/sit/stand/pick up/put down, compared only across adjacent shots with the same main character; normal cross-shot action progression is not counted as a break</td>
<td style="text-align:left"><code>ACTION_BREAK</code> (MODERATE, no automatic repair)</td>
</tr>
<tr>
<td style="text-align:left">Style</td>
<td style="text-align:left">Number of distinct deduplicated values of <code>AIVideoPrompt.style</code></td>
<td style="text-align:left">Distinct count &gt;2 → <code>STYLE_INCONSISTENT</code> (MODERATE)</td>
</tr>
<tr>
<td style="text-align:left">Time</td>
<td style="text-align:left">Difference between a fragment's start and the previous fragment's “start + duration”</td>
<td style="text-align:left">Positive delta &gt;0.1 seconds → <code>TIME_GAP</code> (MAJOR); negative delta → <code>TIME_OVERLAP</code> (ERROR)</td>
</tr>
<tr>
<td style="text-align:left">Prop</td>
<td style="text-align:left">Held props tracked per character; holding is cleared after put down/place/deliver/give/throw/drop/slam/knock over/spill/take off/remove; props mentioned only in dialogue are treated as topics and not counted as held</td>
<td style="text-align:left"><code>PROP_CHANGE</code> (WARNING, no automatic repair)</td>
</tr>
</tbody>
</table>

<p>The pass condition is <code>critical_count == 0</code> and <code>major_count ≤ 3</code>; any CRITICAL, or more than 3 MAJOR issues, fails the check, while other levels are only recorded. An issue signature consists of type, fragment, scene, severity, location, and the first 100 characters of the description, so the same issue at the same location is reported only once; descriptions longer than 500 characters are truncated. Each issue carries <code>source_stage</code>, <code>auto_fixable</code>, and <code>suggestion</code> for repair routing.</p>

<p>False-positive boundaries: the word-list approach is insensitive to near-synonyms and implied actions; “turn head” is not in the action word list; when storyboard or fragment data is missing, the corresponding check is skipped entirely. The action, prop, and scene-frequency checks are marked <code>auto_fixable=False</code>, avoiding wasted re-runs of shot segmentation to “fix” a heuristic verdict.</p>

<h2>Contract-level Checks and Snapshots</h2>
<p>The main-chain entry point is <code>check_with_contract(context, contract)</code>: it first runs the six base checks, then layers contract validation, structured anchors, and cross-chunk validation, and finally the workflow appends style drift detection and records a state snapshot.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Check</th>
<th style="text-align:left">Behavior</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Long-term character absence</td>
<td style="text-align:left"><code>contract.get_character_appearance_consistency()</code> reports characters that never appear for a long stretch; structurally not auto-fixable</td>
</tr>
<tr>
<td style="text-align:left">Scene-character consistency</td>
<td style="text-align:left">The contract scene's <code>characters_in_scene</code> is compared with the actual characters of shots with that <code>scene_id</code>; missing characters trigger <code>CHARACTER_MISSING</code></td>
</tr>
<tr>
<td style="text-align:left">Structured anchors</td>
<td style="text-align:left"><code>build_anchors_from_contract</code> generates character appearance / scene / style <code>ContinuityAnchor</code> values, which are compared fragment by fragment and registered on the timeline</td>
</tr>
<tr>
<td style="text-align:left">Long-script cross-chunk</td>
<td style="text-align:left"><code>CrossChunkValidator</code> checks for characters suddenly disappearing/appearing between chunks and for scene transitions</td>
</tr>
<tr>
<td style="text-align:left">Style drift</td>
<td style="text-align:left"><code>PromptStyleGuardian</code> compares keyword overlap against the global profile: &lt;0.3 is drift, &lt;0.6 is a warning</td>
</tr>
<tr>
<td style="text-align:left">State snapshot</td>
<td style="text-align:left">Each round, <code>take_snapshot</code> records character appearance and fragment progress; <code>get_snapshot_at_time</code> returns the temporally closest snapshot, and <code>get_latest_snapshot</code> returns the newest</td>
</tr>
</tbody>
</table>

<p>Anchors and snapshots are used only for validation and observation: snapshots do not drive state rollback, and contract conflicts do not rewrite confirmed script facts but instead become repair parameters or human tasks. The style profile is preferentially taken from the contract's <code>style_anchor</code>; when missing, it is inferred by type or retrieved from the knowledge base.</p>

<h2>Repair Loop</h2>
<p>Both the quality audit and the continuity guardian convert issues into repair parameters, but their backflow paths differ: the audit always returns to the conversion node, while continuity returns to parsing, segmentation, splitting, or conversion depending on the issue source.</p>


<div class="mermaid">flowchart TB
    Input([Input Raw Script]) --&gt; Parse[Script Parsing&lt;br/&gt;Contract + Global Metadata]
    Parse --&gt; Assets[Asset Plan&lt;br/&gt;Asset Anchors]
    Assets --&gt; Segment[Shot Segmentation]
    Segment --&gt; Split[Fragment Splitting&lt;br/&gt;continuity_notes]
    Split --&gt; Convert[Prompt Conversion&lt;br/&gt;Whole-script Context + Template Reference + seed]
    Convert --&gt; Route[Model Routing&lt;br/&gt;First-frame References + usage Backfill]
    Route --&gt; Audit[Quality Audit&lt;br/&gt;11 Rules + LLM]
    Audit --&gt;|Pass| Continuity[Continuity Guardian&lt;br/&gt;Base Checks + Contract Anchors + Cross-chunk + Style]
    Audit -.-&gt;|NEEDS_REPAIR / RETRY| Convert
    Continuity -.-&gt;|Repair by Source| Parse
    Continuity -.-&gt;|Repair by Source| Segment
    Continuity -.-&gt;|Repair by Source| Split
    Continuity -.-&gt;|Repair by Source| Convert
    Continuity --&gt;|Pass| FinalOutput[Final Output&lt;br/&gt;AIVideoInstructions + Assets + Routing]</div>


<p>Repair parameters are written into <code>state.domain.repair_params</code> keyed by <code>PipelineNode</code>, and each node reads only its own keys; the continuity node also sets <code>needs_continuity_repair</code> and the source stage, and the decision function returns the node name to complete dynamic routing. Repair runs at most 3 rounds (<code>max_continuity_retries</code>); when rounds are exhausted, a CRITICAL issue exists, or the source cannot be located, control hands off to a human.</p>

<p>The audit status is determined by severity rules rather than being pinned to a fixed score line: any ERROR → <code>FAILED</code>; any CRITICAL → <code>CRITICAL_ISSUES</code>; ≥2 MAJOR or MAJOR + 2 MODERATE → <code>MAJOR_ISSUES</code>; any MODERATE → <code>MODERATE_ISSUES</code>; any WARNING or a check pass rate &lt;90% → <code>MINOR_ISSUES</code>; all clear → <code>PASSED</code>.</p>

<p>Scoring is now “check pass rate minus violation deductions”: the base score is the pass rate (0–1), reduced by 1% per INFO, 5% per WARNING, 15% per MODERATE, 30% per MAJOR, 50% per CRITICAL, and 100% per ERROR, capped by count and floored at 0; multiply by 100 and write the result to <code>score</code> and <code>detection_score</code>. The conclusion text lists both the warning count and the names of failed checks, so a failing result can no longer claim “0 warning issues”.</p>

<p>Repair conclusions are verifiable: <code>repair_issue_count</code> and <code>repair_action_count</code> are reported separately, and only repair actions that were actually executed update <code>post_repair_score</code> through rule re-checks, otherwise it stays equal to the detection score; <code>repair_status</code> takes <code>repaired</code> / <code>partial</code> / <code>manual_required</code> / <code>no_action_taken</code>, with an aggregation priority of “no action &gt; manual &gt; partial/completed”. Issues without an automatic strategy enter <code>requires_manual_fix</code> and no longer repeatedly trigger the repair loop; an item that has an automatic strategy but produced zero actions is honestly marked as no action taken.</p>

<h2>RAG Template Recall</h2>
<p>The prompt template library retrieves successful cases by similarity for the conversion node to reference; by default it queries the current script first and, while quota remains, falls back read-only to active templates from other scripts.</p>

<table>
<thead>
<tr>
<th style="text-align:left">Parameter</th>
<th style="text-align:left">Default</th>
<th style="text-align:left">Effect</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>min_similarity_score</code></td>
<td style="text-align:left">0.80</td>
<td style="text-align:left">Templates below the threshold are not injected</td>
</tr>
<tr>
<td style="text-align:left"><code>top_k</code></td>
<td style="text-align:left">2</td>
<td style="text-align:left">Number of templates returned per query</td>
</tr>
<tr>
<td style="text-align:left"><code>include_global</code></td>
<td style="text-align:left">true</td>
<td style="text-align:left">Falls back to other scripts' templates while this script's quota is not full</td>
</tr>
<tr>
<td style="text-align:left"><code>max_injected_patterns</code></td>
<td style="text-align:left">6</td>
<td style="text-align:left">Maximum number of templates injected per task</td>
</tr>
</tbody>
</table>

<p>Retrieval results serve only as contextual references and are not copied directly; matched templates carry <code>source</code> and <code>audit_status</code> metadata, and legacy templates are excluded during both retrieval and injection. Environment variables can override the defaults above via <code>PENSHOT_PROMPT_TEMPLATES__*</code>.</p>

<p>Cross-script recall is read-only: templates from other scripts are never written back into the current script, nor is their audit status modified. When the vector store is empty, the index is unavailable, or retrieval throws an error, an empty result is returned and the main flow is not blocked. For the detailed construction flow, see <a href="/docs/knowledge/rag-knowledge-base">RAG Knowledge Base</a>.</p>

<h2>Fixed Video Seed</h2>
<p>Since 0.4.8, video prompts carry a <code>seed</code> field. Before output, the conversion node calls <code>_apply_video_seed</code> to complete the same value for every fragment that does not yet have a seed: when <code>ShotConfig.video_seed</code> is explicitly configured, it takes precedence; otherwise a SHA-256 hash is computed over the parsed script with <code>metadata</code> / <code>stats</code> removed, the first 8 hexadecimal digits are taken and constrained to below 2^31-1, ensuring the same seed for the same script across repeated runs.</p>

<p><code>global_settings</code> still contains only <code>style_consistency</code> and <code>use_common_negative_prompt</code>; the seed is not written there but lands per fragment in <code>AIVideoPrompt.seed</code>, and the model adapter passes it through to downstream parameters (each model's parameter bundle in <code>model_adapter</code> carries <code>seed</code>). The <code>consistency.seed</code> in asset specifications is an independent suggested value used for static asset generation.</p>

<p>A fixed seed only stabilizes randomness within the same script; carrying the same value across tasks can only reproduce the visual style and cannot guarantee correct content. If the execution layer needs reproducibility, it should record the seed actually used along with the model version.</p>

<h2>Current Limitations</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Limitation</th>
<th style="text-align:left">Status and Impact</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Snapshots are observation-only</td>
<td style="text-align:left"><code>take_snapshot</code> is wired into the main chain, but snapshots are for recording and backtracking and do not drive state rollback</td>
</tr>
<tr>
<td style="text-align:left">Anchors are structural validation</td>
<td style="text-align:left">Contract anchors compare fields and text; they do not generate images and do not correct script facts already confirmed upstream</td>
</tr>
<tr>
<td style="text-align:left">Style drift is keyword-based</td>
<td style="text-align:left"><code>PromptStyleGuardian</code> estimates via English keyword overlap, so it can misjudge Chinese-dominant text or widely differing wording</td>
</tr>
<tr>
<td style="text-align:left">Word-list heuristics</td>
<td style="text-align:left">Near-synonym actions and prop-verb variations can still produce false positives; the related checks are marked as not auto-fixable</td>
</tr>
<tr>
<td style="text-align:left">Cross-chunk validation is conservative</td>
<td style="text-align:left">Character and scene transitions between chunks are checked only for long scripts that are chunked; single-chunk tasks never trigger it</td>
</tr>
<tr>
<td style="text-align:left">Cross-script access is read-only</td>
<td style="text-align:left">Templates from other scripts only participate in recall and are never written back; the current script's index still needs separate construction and migration</td>
</tr>
</tbody>
</table>

<p>For node-level inputs, outputs, and failure degradation, see <a href="/docs/core-design/nodes">Workflow Nodes</a>; for global orchestration and routing, see <a href="/docs/core-design/architecture">Technical Architecture</a>; for knowledge base construction details, see <a href="/docs/knowledge/rag-knowledge-base">RAG Knowledge Base</a>.</p>
