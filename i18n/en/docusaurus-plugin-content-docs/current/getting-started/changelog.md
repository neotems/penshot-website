---
title: "Changelog"
sidebar_label: "Changelog"
description: "PenShot release history from 0.1 to 0.4.9: features and fixes, contract changes, data migration and upgrade notes, including the Apache-2.0 license migration."
keywords: ["PenShot changelog","CHANGELOG","release notes","upgrade guide","semantic versioning","0.4.9","0.4.8","Apache-2.0","contract version"]
---

<p>This page records PenShot's official releases by semantic version and highlights the changes that alter the output structure, the contracts or default behavior. For commit-level details and release notes see <a href="https://github.com/neopen/story-shot-agent/releases" target="_blank" rel="noopener">GitHub Releases</a>.</p>

<blockquote>The prose on this site is written against the v0.4.9 source. 0.4.6–0.4.9 are all compatibility fixes or security hardening: the contract schema stays at <code>0.4.4</code> and SDK, REST and MCP usage is unchanged. From 0.4.9 the license moves from MIT to Apache-2.0.</blockquote>

<h2>Release Overview</h2>
<table>
<thead>
<tr><th style="text-align:left">Version</th><th style="text-align:left">Date</th><th style="text-align:left">Type</th><th style="text-align:left">Highlights</th><th style="text-align:left">Compatibility</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>v0.4.9</code></td><td style="text-align:left">2026-11-26</td><td style="text-align:left">Fix / compliance</td><td style="text-align:left">Closed out false positives in camera movement, props, characters, locations and the audit loop; license migrated to Apache-2.0</td><td style="text-align:left">Compatible; redistribution must follow Apache-2.0</td></tr>
<tr><td style="text-align:left"><code>v0.4.8</code></td><td style="text-align:left">2026-11-21</td><td style="text-align:left">Fix</td><td style="text-align:left">Consistency closure across continuity, memory, reports and checkpoints</td><td style="text-align:left">Compatible; new optional report fields</td></tr>
<tr><td style="text-align:left"><code>v0.4.7</code></td><td style="text-align:left">2026-11-20</td><td style="text-align:left">Fix</td><td style="text-align:left">Scene authority, contract repair and P0–P2 quality closure</td><td style="text-align:left">Compatible; new optional metadata</td></tr>
<tr><td style="text-align:left"><code>v0.4.6</code></td><td style="text-align:left">2026-11-17</td><td style="text-align:left">Security</td><td style="text-align:left">Environment variable expansion, callback SSRF and public config redaction</td><td style="text-align:left">Compatible; new <code>penshot.security</code></td></tr>
<tr><td style="text-align:left"><code>v0.4.5</code></td><td style="text-align:left">2026-11-14</td><td style="text-align:left">Fix</td><td style="text-align:left">Storyboard defect closure, duration and deduplication, first-frame sanitization, asset and style evidence</td><td style="text-align:left">Compatible; new optional fields</td></tr>
<tr><td style="text-align:left"><code>v0.4.4</code></td><td style="text-align:left">2026-11-11</td><td style="text-align:left">Fix</td><td style="text-align:left">Continuity closed loop, first-frame semantics, asset references, template recall and quality rules</td><td style="text-align:left">Contract raised to 0.4.4; old templates must be migrated</td></tr>
<tr><td style="text-align:left"><code>v0.4.3</code></td><td style="text-align:left">2026-11-09</td><td style="text-align:left">Feature</td><td style="text-align:left">Model routing and structured camera control</td><td style="text-align:left">Adds <code>route_plan</code>; routing failures do not block</td></tr>
<tr><td style="text-align:left"><code>v0.4.2</code></td><td style="text-align:left">2026-11-06</td><td style="text-align:left">Feature</td><td style="text-align:left">Declarative asset plan, downstream handoff and manual asset editing</td><td style="text-align:left">Adds <code>asset_plan</code> / <code>asset_manifest</code></td></tr>
<tr><td style="text-align:left"><code>v0.4.1</code></td><td style="text-align:left">2026-11-05</td><td style="text-align:left">Feature</td><td style="text-align:left">Continuity pre-constraints and report hardening</td><td style="text-align:left">Compatible</td></tr>
<tr><td style="text-align:left"><code>v0.4.0</code></td><td style="text-align:left">2026-11-03</td><td style="text-align:left">Feature</td><td style="text-align:left">Target model adaptation layer integrated into the main pipeline</td><td style="text-align:left">Compatible</td></tr>
</tbody>
</table>

<h2>v0.4.9 · 2026-11-26</h2>
<p>Using the run logs of three real screenplays as samples, this release closes out false positives and false blocks in the storyboard pipeline across camera movement, props, characters, locations, audit and routing; the license also moves to Apache-2.0. Functional changes concentrate on storyboarding, continuity, prompt conversion, model routing and workflow decisions.</p>

<h3>Camera Movement Detection and Duration</h3>
<ul>
<li>English camera movement keywords now match on word boundaries: <code>pan</code> no longer matches <code>apartment</code>, <code>pants</code> or <code>panic</code>, and <code>tilt</code> no longer matches character poses such as <code>head tilted</code>; verb inflections such as <code>pans</code>, <code>panning</code>, <code>zooms</code> and <code>orbits</code> are now covered.</li>
<li>Fixed incorrect <code>camera.motion</code> values polluting storyboard duration estimates through motion detection (motion uses a different baseline than static); the same detection in the model adapter is fixed as well, and the resulting spurious “camera keyword conflict” warnings are eliminated.</li>
</ul>

<h3>Prop, Action and Character Continuity</h3>
<ul>
<li>Prop possession now uses an explicit release model: after actions such as put down, place on, hand to, give to, throw, drop, slam, bump into and knock over, take off and take out, the possession state is cleared; when the released object does not match, the currently held prop is cleared.</li>
<li>Props mentioned inside dialogue elements are treated as topics and no longer counted toward character possession; a structured <code>prop_object</code> is only trusted when it appears in the element's original text, otherwise extraction falls back to holding-verb text.</li>
<li>Action breaks are compared only between adjacent shots of the same character, so normal narrative progression such as <code>gaze → pick up → step forward</code> is no longer judged an action break.</li>
<li>Voice-over characters or characters that only appear as sound (such as the other party on a phone call) are counted toward coverage via their dialogue element's shot assignment, so <code>character_not_in_shots</code> is no longer falsely reported.</li>
</ul>

<h3>Location Rewriting and Scene Anchoring</h3>
<ul>
<li>Added a location vocabulary for “coffee shop / café / street corner”: when the planned location reads “beside the bench outside the coffee shop on a city street corner”, <code>cafe</code>, <code>coffee shop</code>, <code>street</code> and <code>street corner</code> in the prompt are treated as the same location instead of blocking the fragment as an unplanned location.</li>
<li>Fixed collocations that are not locations, such as <code>library card</code>, are masked before detection; short words covered by longer location terms are suppressed by matched span, so no conflicts remain after a successful rewrite.</li>
<li>The storyboard stage now keeps fragment continuity notes and adds the scene ID, fixing scene resolution during location rewriting.</li>
</ul>

<h3>Audit, Routing and Text Detection</h3>
<ul>
<li>Aligned with the continuity check: when every pending moderate issue lands in <code>requires_manual_fix</code> (no automated strategy), a warning is recorded and execution continues, instead of repairing repeatedly until the audit loop limit is exceeded, the task hands over to human intervention and finally fails on timeout.</li>
<li>The model support check now uses the capability registry (<code>get_capability</code> / <code>parse_model_name</code>), fixing an <code>AttributeError</code> caused by accessing the non-existent <code>ShotConfig.supported_models</code>; registered models such as <code>kling_3</code> and <code>runway_gen4</code> are no longer misjudged as unsupported.</li>
<li><code>critical_text</code> detection is stricter: a bare “sign / signboard” no longer constitutes a readable-text requirement, which now needs explicit wording such as “text / lettering / reads / shop name”; atmospheric signs such as “the coffee shop sign is blurrily visible” no longer trigger false reports that the first frame lacks text evidence.</li>
</ul>

<h3>License and Upgrade</h3>
<ul>
<li>The project license moves from MIT to Apache-2.0, with unified SPDX header comments, a new <code>NOTICE</code> and a matching replacement of <code>LICENSE</code>; downstream redistribution must keep <code>LICENSE</code> and <code>NOTICE</code>.</li>
<li>No breaking API changes: the contract schema, SDK usage and configuration keys stay compatible.</li>
<li>All behavioral changes reduce false positives: a fragment's <code>camera.motion</code> may return to <code>static</code> or to the real camera movement from a misjudged <code>pan</code> / <code>tilt</code>, and storyboard duration estimates change accordingly; atmospheric-sign fragments are no longer routed for <code>critical_text</code> reasons; moderate issues without an automated strategy no longer block the pipeline and are instead carried as manual items in the output <code>warnings</code>.</li>
</ul>

<h2>v0.4.8 · 2026-11-21</h2>
<p>Consistency closure across continuity, memory, reports and checkpoints. No breaking changes and no data migration needed; configuration keys and SDK usage stay unchanged.</p>

<h3>Continuity and Audit</h3>
<ul>
<li>When no continuity issue can be repaired automatically, an <code>unfixable_skipped</code> round is recorded; <code>final_status</code> changes from <code>not_checked</code> to <code>continued_with_issues</code>, so it no longer contradicts the fact that the check ran and the flow continued.</li>
<li>Appearance continuity state clauses no longer mix in costume anchors, so the same character is not falsely reported as changing appearance because of an action or emotion.</li>
<li>Scene and character anchors, state snapshots, cross-block validation for long screenplays and style drift detection are now formally on the main pipeline; props are parsed structurally and written into the scene contract.</li>
<li>The audit model-support check is aligned with the capability registry; historical stage statistics without completeness are no longer misjudged as <code>poor</code>; stage issues are recomputed after repair to avoid no-op loops; the <code>last_audit_result</code> state field is declared, fixing inconsistent audit state caused by a missing field when restoring from a checkpoint.</li>
</ul>

<h3>Memory and Prompts</h3>
<ul>
<li>The three memory layers now share <code>BaseMemoryLayer</code> with unified key-based access, cleanup and statistics scaffolding; the read path and workflow key consistency are fixed.</li>
<li>Medium-term summary read/write now consistently uses <code>medium_summary.json</code> and can be read back after a restart; long-term memory gains a retention limit <code>long_term_max_documents</code> (default 500) that automatically prunes the oldest records after writing.</li>
<li>Fragments get a fixed <code>seed</code>: an explicit configuration wins, otherwise a stable value is derived from the screenplay content; the audio chain resets every round, screenplay language inference and audio prompt normalization are added, and templates can be migrated across screenplays.</li>
</ul>

<h3>Checkpoints and Reports</h3>
<ul>
<li>The same task uses a stable <code>thread_id</code> (<code>{script_id}_{task_id}</code>); when a task starts it detects the most recent unfinished snapshot and continues from <code>None</code>; at the end of a task old checkpoints are pruned according to <code>max_checkpoints_per_script</code>, and the checkpoint connection is released when the app shuts down.</li>
<li><code>quality_report.json</code> gains <code>post_repair_score</code>, <code>repair_status</code>, <code>repair_issue_count</code> and <code>repair_action_count</code>; the post-repair recheck score is no longer confined to the audit details.</li>
<li><code>repair_history.json</code> summarizes repair actions from the quality audit stage, with <code>repair_count</code> consistent with the logs and new separate <code>continuity_repair_count</code> / <code>quality_repair</code> breakdowns.</li>
<li><code>continuity_report.json</code>'s <code>final_status</code> gains the value <code>continued_with_issues</code>; downstream code relying on the old enum values should handle unknown values with a fallback.</li>
</ul>

<h2>v0.4.7 · 2026-11-20</h2>
<p>Scene authority, the contract repair loop and P0–P2 quality closure. The contract schema stays at <code>0.4.4</code> and all new metadata is optional.</p>

<h3>Scenes and First Frames</h3>
<ul>
<li>When a fragment's scene already has a registered first-frame asset, the planned scene is the only authority and generation no longer degrades to text-to-video; a mismatch between the planned scene and the first-frame asset counts as a contract violation and joins the quality audit and repair.</li>
<li>Prompts are rewritten according to the planned location; a location conflict blocks the fragment directly and the warning reports the planned location and the expected first-frame asset. Location resolution now goes <code>scene_id</code> → <code>continuity_notes</code> scene → unique location name in the screenplay, and skips when ambiguous instead of guessing wrong.</li>
<li>Shot-size expressions are normalized consistently and detection is tightened while subjective angles such as POV are preserved; only one rewrite summary is emitted per round.</li>
</ul>

<h3>Contract and Repair Loop</h3>
<ul>
<li>Repair parameters now use deterministic issue codes and are settled against real actions, avoiding “fake repairs” and no-op retries; repair status is kept by priority, and converged, degraded and manual items are no longer double-counted in <code>requires_manual_fix</code>.</li>
<li><code>unknown_character</code> distinguishes real characters in the screenplay from generation hallucinations: a real character converges once registered in the contract, and repairs are only dispatched for hallucinated characters; composite main characters (such as “Li Ming, Zhang Chen”) are validated and repaired per character.</li>
<li>Style issues now converge deterministically: a unified <code>[Style: ...]</code> prefix with conflicting style phrases removed; when there is no reliable style source the item goes to manual handling instead of retrying pointlessly or reporting <code>repaired</code>.</li>
<li>The audit node and the post-repair recheck only trust the final artifact snapshot, so converged historical violations are no longer deducted again.</li>
</ul>

<h3>Audit and Observability</h3>
<ul>
<li>Audit status, score and verdict are all computed from the check pass rate, and the verdict lists the failed checks.</li>
<li>Test runs no longer write <code>logs/penshot_&lt;date&gt;.log</code>; <code>PENSHOT_LOG_TO_FILE=0</code> disables file logging and <code>PENSHOT_LOG_FILE</code> sets the log path.</li>
<li>Over-long fragment truncation is written to <code>dropped_duration</code> / <code>manual_review_required</code>, and a <code>truncation_report</code> is emitted in the fragment sequence metadata for downstream and manual review.</li>
<li>In plan mode the asset pending log drops from WARNING to INFO and reports the actual number still to be generated; the camera conflict vocabulary is aligned with same-family detection, reducing false positives on synonymous camera movements.</li>
</ul>

<h2>v0.4.6 · 2026-11-17</h2>
<p>Security hardening on the REST and configuration side, with external behavior kept compatible.</p>

<ul>
<li>Configuration environment variable expansion is restricted to trusted references, preventing untrusted input from reading host environment variables through the <code>${VAR}</code> form.</li>
<li><code>callback_url</code> now validates protocol, credentials, port, internal hostnames and private network addresses; after DNS resolution it pins the verified public IP before sending the request, preventing SSRF and DNS rebinding.</li>
<li><code>GET /api/v1/config</code> now returns a redacted public configuration response and no longer exposes local paths, database connection strings or internal client secret objects.</li>
<li>Extracted a unified <code>penshot.security</code> package (<code>env_refs</code> / <code>ssrf</code> / <code>request_config</code>) reused by REST validation and task callbacks.</li>
<li>Compatibility: requests that override <code>checkpoint_dir</code> or <code>postgres_uri</code> are reset / stripped; other fields and usage are unchanged.</li>
</ul>

<h2>v0.4.5 · 2026-11-14</h2>
<p>Storyboard defect fixes and asset chain closure. No breaking API changes; SDK usage stays unchanged.</p>

<h3>Storyboard Generation</h3>
<ul>
<li>Fragment durations are now derived deterministically from action nodes, and a total fragment-duration report is output; warnings only fire when the result materially deviates from the shot plan.</li>
<li>Added detection, merging and re-splitting of over-long duplicate fragments in the same shot, with fragment references kept consistent after renumbering.</li>
<li>First-frame prompts are cleaned of Chinese shot terms, <code>action:</code>, and broadcast and sound-effect markers while English shot sizes are kept; audio-only fragments fall back to an empty frame.</li>
<li>Added screenplay language inference and audio prompt normalization, outputting <code>dialogue_language</code>.</li>
</ul>

<h3>Asset and Style Consistency</h3>
<ul>
<li>Style anchoring evidence now extends to ambient sound and lighting; without signals it falls back to mood / lighting / palette and writes the provenance.</li>
<li>The costume material vocabulary is extended and materials given in the screenplay are backfilled with priority; asset declaration and backfill form a closed loop where missing items are visible and can be filled in.</li>
<li>Assets missing key costume fields now degrade to a silhouette or back view instead of blocking the fragment.</li>
</ul>

<h3>Quality Gate and P0 Fixes</h3>
<ul>
<li>When a scene anchor does not match, the fragment is replaced or blocked automatically, and the blocked state survives route rebuilding.</li>
<li>A repair stage with zero actions must raise an error and be flagged, and detection scores and repair scores are reported separately.</li>
<li>When <code>below_threshold</code> is released, a <code>quality_gate</code> marker is written so downstream can distinguish “passed” from “released in degraded mode”.</li>
<li>The quality audit now trusts contract validation results; <code>critical_text</code> is judged only by readable text; shot size follows the shot plan while preserving POV; stairwell/corridor synonyms are normalized.</li>
</ul>

<h3>Upgrade and Compatibility</h3>
<ul>
<li>Newly added fields such as <code>degraded_assets</code>, <code>dialogue_language</code> and the <code>quality_gate</code> marker are all optional, and older artifacts can still be parsed.</li>
<li>No data migration is required; to use the new quality markers, simply re-run tasks after upgrading.</li>
</ul>

<h2>v0.4.4 · 2026-11-11</h2>
<p>Continuity closed loop and first-frame semantics hardening; this is the release with the most concentrated behavioral changes of the phase.</p>

<h3>Continuity and Repair Loop</h3>
<ul>
<li>Cross-scene transitions now insert deterministic transition shots, fixing the problem where <code>scene_jump</code> retries kept re-running the storyboard without resolving the issue.</li>
<li>Single-round appearance continuity comparison now uses the main costume set, so added or removed accessories and footwear are no longer falsely reported as an “appearance change”.</li>
<li>Character appearance anchors now keep only appearance clauses from free text, taking the first value per field whitelist to prevent emotions, action words and truncated words from polluting the anchor.</li>
<li>Style dimensions are completed to six-dimension prefixes by genre/mood, mutually exclusive lighting keeps only one family, and genre aliases are normalized with provenance output.</li>
</ul>

<h3>First Frames and Asset References</h3>
<ul>
<li>Character three-view sheets and prop stills are no longer used as first frames; <code>asset_ref</code> now only represents a fragment's first frame. <code>usage.fragments</code> is backfilled and kept consistent with routing references.</li>
<li>When a scene already has a registered scene asset, image-to-video routing no longer degrades to text-to-video; fragments without a main character also use the scene first frame for two-stage generation.</li>
<li>Fixed a broken phrase (“of nothing”) produced by first-frame prompts in old artifacts; non-character placeholder names are normalized to empty.</li>
</ul>

<h3>Prompts, Templates and Quality Rules</h3>
<ul>
<li>Fixed template index loading that treated the old filename as empty and thus matched nothing, and where a single-document index overwrote the existing index; added structured retrieval diagnostics and read-only recall snapshots.</li>
<li>Template ingestion now unifies the quality audit and memory layer policies, writing <code>source</code> / <code>audit_status</code>, with defective legacy templates excluded from recall by default.</li>
<li>Added four quality rules: appearance anchor pollution, shot size inconsistent with the prompt, mutually exclusive lighting coexisting, and missing asset usage scope; violations carry locatable <code>fragment_id</code> / <code>asset_id</code>.</li>
<li>Shot-size consistency is judged by the final prompt, preserving the source shot size and original value provenance.</li>
</ul>

<h3>Upgrade and Migration</h3>
<ul>
<li><code>CONTRACT_SCHEMA_VERSION</code> is raised to <code>0.4.4</code>, consistent with <code>asset_plan</code>, <code>asset_manifest</code> and the routing contract; all new fields are optional. This contract version holds through 0.4.9.</li>
<li>Defective templates already ingested in 0.4.3 need a one-time migration: <code>python scripts/migrate_prompt_templates_044.py</code> defaults to dry-run, add <code>--apply</code> after confirming to write; <code>--script-id</code> restricts it to a single screenplay.</li>
<li>The migration first backs up each screenplay's <code>templates_cache.json</code> and <code>index_store/</code>; defective templates are only quarantined, not deleted from the underlying data, and the index is fully rebuilt from the active cache afterwards.</li>
<li>Recall thresholds default to <code>min_similarity_score=0.80</code>, <code>top_k=2</code> and <code>max_injected_patterns=6</code>, overridable through <code>PENSHOT_PROMPT_TEMPLATES__*</code>.</li>
<li>If downstream code uses <code>asset_ref</code> as a character three-view or prop image, it must switch to reading the fragment first-frame reference, otherwise it will get an empty value or the scene first frame.</li>
</ul>

<h2>v0.4.3 · 2026-11-09</h2>
<p>Adds model routing and structured camera control, decoupling prompt generation from target model decisions.</p>

<ul>
<li>Registers capabilities for five models, <code>runway_gen4</code>, <code>kling_3</code>, <code>luma_dream</code>, <code>sora_2</code> and <code>pika_2</code>: maximum duration, image-to-video support, camera control, consistency and style tendencies.</li>
<li>Routing decisions are generated from readable text, shot complexity, character consistency needs, style tendencies and duration, output to <code>instructions.route_plan</code>, with a model-specific prompt package generated for each fragment.</li>
<li>Fragments with critical text or high consistency needs can use two-stage “static first frame + action driven” image-to-video; first-frame references come only from the asset manifest and never fall back to stale contract references.</li>
<li>Routing failures only record a warning and set <code>route_plan</code> to <code>null</code> without blocking the main flow; fragments that fail the quality gate enter <code>blocked_fragments</code>.</li>
<li>Fixed repeated <code>time_gap</code> retries and continuity node crashes.</li>
</ul>

<h2>v0.4.2 · 2026-11-06</h2>
<p>Introduces the declarative asset plan and downstream handoff; PenShot calls no text-to-image API by default.</p>

<ul>
<li><code>asset_plan</code> describes “what to generate” with three asset categories, <code>character_sheet</code>, <code>prop</code> and <code>scene</code>, including prompts, negative prompts, size, viewpoint and state.</li>
<li>Fragments reuse assets through <code>references</code>, characters distinguish <code>identity_reference</code> from the first-frame reference, and <code>usage.fragments</code> shows which fragments use each asset, enabling on-demand generation.</li>
<li>After generating assets downstream, <code>asset_manifest</code> (<code>bindings</code>, <code>asset_id_map</code>) can be sent back to connect real asset references to PenShot and skip duplicate generation.</li>
<li>The human intervention node gains <code>[7] EDIT_ASSET</code>: asset prompts can be edited and the asset node rebuilt, with edits accumulated in <code>execution.asset_prompt_edits</code>.</li>
<li>Asset states include <code>pending</code>, <code>generated</code>, <code>failed</code> and <code>skipped</code>; the manifest only covers existing assets and never adds or removes asset specs.</li>
</ul>

<h2>v0.4.1 · 2026-11-05</h2>
<p>Wraps up continuity pre-constraints and hardens reports.</p>

<ul>
<li>Continuity pre-constraints wrapped up: constraints move earlier into the generation stage, reducing ineffective “rework after generation” loops.</li>
<li>The continuity repair loop plus persistence of <code>continuity_report.json</code> and <code>repair_history.json</code>; the report adds cumulative detection issue statistics.</li>
<li>Fixed the issue where asynchronous persistence of the continuity report could not be awaited.</li>
</ul>

<h2>v0.4.0 · 2026-11-03</h2>
<p>Adds the target model adaptation layer and integrates it into the main pipeline.</p>

<ul>
<li>Prompt conversion results are unified as <code>AIVideoInstructions</code>, and the adaptation layer rewrites style prefixes, negative prompts, camera fields, resolution and motion parameters per target model.</li>
<li>Model adaptation is separated from prompt generation, and later versions build per-fragment automatic model selection on top of it.</li>
</ul>

<h2>0.3.x Series</h2>
<table>
<thead>
<tr><th style="text-align:left">Version</th><th style="text-align:left">Date</th><th style="text-align:left">Main changes</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>0.3.12</code></td><td style="text-align:left">2026-11-01</td><td style="text-align:left">Fixed Qwen private MaaS connectivity, embedding compatibility and JSON truncation; aligned the path configuration structure</td></tr>
<tr><td style="text-align:left"><code>0.3.11</code></td><td style="text-align:left">2026-10-14</td><td style="text-align:left">Fixed Qwen model dependency issues</td></tr>
<tr><td style="text-align:left"><code>0.3.10</code></td><td style="text-align:left">2026-10-13</td><td style="text-align:left">Refactored the Docker configuration</td></tr>
<tr><td style="text-align:left"><code>0.3.9</code></td><td style="text-align:left">2026-10-13</td><td style="text-align:left">LLM client supports OpenAI-compatible Chat; adjusted the default configuration</td></tr>
<tr><td style="text-align:left"><code>0.3.8</code></td><td style="text-align:left">2026-09-19</td><td style="text-align:left">Automatically enables local rule-based parsing when the LLM fails; fixed Redis connectivity and config adaptation; added automatic LLM dependency detection; Chroma now initializes asynchronously</td></tr>
<tr><td style="text-align:left"><code>0.3.7</code></td><td style="text-align:left">2026-09-02</td><td style="text-align:left">Docker publishing moved from GHCR to Docker Hub; tidied up CI and lint configuration</td></tr>
<tr><td style="text-align:left"><code>0.3.6</code></td><td style="text-align:left">2026-07-23</td><td style="text-align:left">Client scripts, integrity fixes, convention cleanup and boundary checks</td></tr>
<tr><td style="text-align:left"><code>0.3.5</code></td><td style="text-align:left">2026-07-17</td><td style="text-align:left">Refactored the prompt audio output structure; unified the quality audit and repair models; fixed audit issues in each stage</td></tr>
<tr><td style="text-align:left"><code>0.3.4</code></td><td style="text-align:left">2026-05-21</td><td style="text-align:left">Reranking enabled by default; nodes no longer decide automatically by default and use console-based human interaction instead; short-term memory persists locally when Redis is unavailable; fixed knowledge base vector retrieval and reranking</td></tr>
<tr><td style="text-align:left"><code>0.3.3</code></td><td style="text-align:left">2026-05-15</td><td style="text-align:left">Workflow state checkpoints now support persistence; improved memory flow and human intervention; fixed retriever references and memory counting</td></tr>
<tr><td style="text-align:left"><code>0.3.2</code></td><td style="text-align:left">2026-05-05</td><td style="text-align:left">Data isolated per screenplay; three-layer memory responsibilities split; added corruption recovery, offline mode and silent degradation; shot type deduplication and diversity</td></tr>
<tr><td style="text-align:left"><code>0.3.1-beta</code></td><td style="text-align:left">2026-05-03</td><td style="text-align:left">Added a cross-block consistency validator and a global consistency contract; split task and workflow responsibilities; retriever configuration and knowledge base improvements</td></tr>
<tr><td style="text-align:left"><code>0.3.0</code></td><td style="text-align:left">2026-04-27</td><td style="text-align:left">Introduced llamaIndex and the RAG knowledge base; screenplay parsing supports local rules; performance and consistency optimizations</td></tr>
</tbody>
</table>

<h2>0.2.x Series</h2>
<table>
<thead>
<tr><th style="text-align:left">Version</th><th style="text-align:left">Date</th><th style="text-align:left">Main changes</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>0.2.4</code></td><td style="text-align:left">2026-04-08</td><td style="text-align:left">Fixed node retry mechanisms and “infinite loops”; fixed the human intervention node; configuration standardization</td></tr>
<tr><td style="text-align:left"><code>0.2.3</code></td><td style="text-align:left">2026-04-06</td><td style="text-align:left">Upgraded LangChain and LLM dependencies; added screenplay IDs and per-screenplay memory; custom video style parameters supported</td></tr>
<tr><td style="text-align:left"><code>0.2.2</code></td><td style="text-align:left">2026-04-01</td><td style="text-align:left">Unified client interfaces; introduced embedding models and a layered memory architecture; HTTP service available; fine-grained task pool progress; fixed the MCP Server</td></tr>
<tr><td style="text-align:left"><code>0.2.1</code></td><td style="text-align:left">2026-03-29</td><td style="text-align:left">Enhanced the quality audit agent; added the continuity guardian node; unified JSON output models; fixed Function Call and task pool responses</td></tr>
<tr><td style="text-align:left"><code>0.2.0</code></td><td style="text-align:left">2026-03-25</td><td style="text-align:left">Task pool supports concurrency, waiting, persistence and stop/resume; added Function Call, CLI and MCP Server; REST supports batch and synchronous submission</td></tr>
</tbody>
</table>

<h2>0.1.x Series</h2>
<table>
<thead>
<tr><th style="text-align:left">Version</th><th style="text-align:left">Date</th><th style="text-align:left">Main changes</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>0.1.3-beta</code></td><td style="text-align:left">2026-03-06</td><td style="text-align:left">Added audio prompts synchronized with video (dialogue, background sound, voice-over); fixed fragment joins, splitting and parsing loss; standardized API output</td></tr>
<tr><td style="text-align:left"><code>0.1.2-alpha</code></td><td style="text-align:left">2026-02-28</td><td style="text-align:left">Improved video splitting; quality audit covers more dimensions; prompts add close-up and detail descriptions</td></tr>
<tr><td style="text-align:left"><code>0.1.1-alpha.1</code></td><td style="text-align:left">2026-02-12</td><td style="text-align:left">First public alpha: a LangGraph-based multi-agent pipeline covering screenplay parsing, shot segmentation, fragment splitting, prompt conversion and quality audit</td></tr>
</tbody>
</table>

<h2>Upgrade and Compatibility</h2>
<p>Before upgrading, pin the version number and keep one replayable set of old artifacts; when a contract change is involved, handle it as described in the table below.</p>

<table>
<thead>
<tr><th style="text-align:left">Upgrade path</th><th style="text-align:left">What to handle</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">0.4.8 → 0.4.9</td><td style="text-align:left">No breaking changes; the license moves to Apache-2.0, so redistribution must keep <code>LICENSE</code> and <code>NOTICE</code>; if downstream relies on <code>camera.motion</code> or <code>critical_text</code> decisions, adjust expectations to the reduced false-positive results</td></tr>
<tr><td style="text-align:left">0.4.7 → 0.4.8</td><td style="text-align:left">No migration needed; read the new <code>post_repair_score</code>, <code>repair_status</code> and <code>repair_history</code> fields as needed; add a fallback for unknown <code>final_status</code> enum values</td></tr>
<tr><td style="text-align:left">0.4.6 → 0.4.7</td><td style="text-align:left">No migration needed; read <code>truncation_report</code> and <code>scene_prompt_realign_summary</code> as needed; test environments can set <code>PENSHOT_LOG_TO_FILE=0</code> to isolate file logging</td></tr>
<tr><td style="text-align:left">0.4.5 → 0.4.6</td><td style="text-align:left">Callback URLs must pass SSRF validation (only public targets are allowed by default); requests cannot override <code>checkpoint_dir</code> / <code>postgres_uri</code>; <code>/config</code> returns fewer fields</td></tr>
<tr><td style="text-align:left">0.4.4 → 0.4.5</td><td style="text-align:left">No changes needed; read <code>degraded_assets</code>, <code>dialogue_language</code> and the <code>quality_gate</code> marker as needed</td></tr>
<tr><td style="text-align:left">0.4.3 → 0.4.4</td><td style="text-align:left">Run the template migration script (dry-run first, then <code>--apply</code>); verify downstream <code>asset_ref</code> semantics; the quality audit gains four rules, so check your warning consumption logic</td></tr>
<tr><td style="text-align:left">0.4.2 → 0.4.3</td><td style="text-align:left">Read <code>instructions.route_plan</code>; handle <code>null</code> and <code>blocked_fragments</code>; for image-to-video, wire in scene first-frame references</td></tr>
<tr><td style="text-align:left">0.4.1 → 0.4.2</td><td style="text-align:left">The asset node now only outputs <code>asset_plan</code> by default and generates no images; downstream asset generation and <code>asset_manifest</code> backfill must be integrated</td></tr>
<tr><td style="text-align:left">0.4.0 → 0.4.1</td><td style="text-align:left">No interface changes; re-running a task once is recommended to produce a new continuity report</td></tr>
<tr><td style="text-align:left">0.3.x → 0.4.x</td><td style="text-align:left">Upgrade to 0.4.9 and complete the template migration first, then enable the asset plan and model routing as needed; old 0.3.x templates do not automatically gain the 0.4.4 <code>audit_status</code></td></tr>
</tbody>
</table>

<h3>Contract and Documentation Mapping</h3>
<table>
<thead>
<tr><th style="text-align:left">Contract / field</th><th style="text-align:left">Since version</th><th style="text-align:left">Notes</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>AIVideoInstructions</code></td><td style="text-align:left">0.4.0</td><td style="text-align:left">Unified prompt artifact; the model adaptation layer rewrites on top of it</td></tr>
<tr><td style="text-align:left"><code>asset_plan</code></td><td style="text-align:left">0.4.2</td><td style="text-align:left">Declarative asset plan, see <a href="/docs/advanced/asset-handoff">Asset Plan and Handoff</a></td></tr>
<tr><td style="text-align:left"><code>asset_manifest</code></td><td style="text-align:left">0.4.2</td><td style="text-align:left">Downstream asset reference backfill, with the field structure as of 0.4.4</td></tr>
<tr><td style="text-align:left"><code>route_plan</code></td><td style="text-align:left">0.4.3</td><td style="text-align:left">Located at <code>instructions.route_plan</code>, see <a href="/docs/advanced/model-routing">Model Routing</a></td></tr>
<tr><td style="text-align:left">Two-stage first frame</td><td style="text-align:left">0.4.3</td><td style="text-align:left"><code>first_frame_instruction</code> and the scene first-frame reference, see <a href="/docs/advanced/first-frame">First Frames and Image-to-Video</a></td></tr>
<tr><td style="text-align:left">Truncation metadata</td><td style="text-align:left">0.4.7</td><td style="text-align:left"><code>dropped_duration</code>, <code>manual_review_required</code> and <code>truncation_report</code></td></tr>
<tr><td style="text-align:left">Repair summary fields</td><td style="text-align:left">0.4.8</td><td style="text-align:left">Quality report fields such as <code>post_repair_score</code>; <code>final_status=continued_with_issues</code></td></tr>
<tr><td style="text-align:left">Contract version</td><td style="text-align:left">0.4.4</td><td style="text-align:left"><code>CONTRACT_SCHEMA_VERSION = 0.4.4</code>, unchanged in 0.4.5–0.4.9</td></tr>
</tbody>
</table>

<h2>Versioning and Documentation Policy</h2>
<ul>
<li>0.x stage: minor version numbers add backward-compatible features and patch numbers carry compatible fixes; no 1.0-level API stability is promised yet.</li>
<li>Breaking changes, default behavior changes and data migrations appear both on this page and in the corresponding Release Notes, and each one should be checked before upgrading.</li>
<li>The site maintains a single copy of the latest documentation and does not copy pages per version; the source baseline noted in the prose explains which review pass these descriptions correspond to.</li>
<li>The project uses the Apache-2.0 license from 0.4.9 onwards; 0.4.8 and earlier are still distributed under MIT.</li>
<li>Packages are governed by <a href="https://pypi.org/project/penshot/" target="_blank" rel="noopener">PyPI</a>, and container images by <a href="https://hub.docker.com/r/neotems/penshot" target="_blank" rel="noopener">Docker Hub</a>.</li>
</ul>

<h2>Related Links</h2>
<ul>
<li><a href="https://github.com/neopen/story-shot-agent/releases" target="_blank" rel="noopener">GitHub Releases</a>: build artifacts and release notes for every version.</li>
<li><a href="https://github.com/neopen/story-shot-agent/blob/main/CHANGELOG.md" target="_blank" rel="noopener">CHANGELOG.md</a>: the original change record inside the repository.</li>
<li><a href="/docs/getting-started/quick-start">Quick Start</a>: installation and first run; <a href="/docs/integrations/integration">Integration Guide</a>: interfaces and response structure.</li>
</ul>
