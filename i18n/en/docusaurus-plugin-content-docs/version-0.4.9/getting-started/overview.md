---
title: "Project Overview"
sidebar_label: "Project Overview"
description: "PenShot is an open-source screenplay-to-storyboard agent built on LangGraph: it breaks a screenplay of any length into 5-second-scale AI video prompt fragments with consistent characters and scenes, and outputs an asset plan and model routing results. This page covers the workflow, core capabilities, output structure and current version boundaries."
keywords: ["PenShot","Project Overview","screenplay-to-storyboard agent","LangGraph","multi-agent","screenplay to video","AI video storyboard","asset plan","model routing","open source"]
---

<p>PenShot (<code>story-shot-agent</code>) is an open-source screenplay-to-storyboard agent built on LangGraph: give it a screenplay of any length and it returns storyboard prompt packages that can be handed to video models such as Sora, Runway, Veo and Kling to generate fragment by fragment, together with an asset plan and model routing results. Current version <strong>v0.4.9</strong>.</p>

<h2>Positioning</h2>
<p>Mainstream video models usually generate only 5–10 seconds of footage per call, so a longer film has to be split, generated segment by segment and then stitched. PenShot handles the most error-prone step in that chain: breaking the screenplay into fragments that respect the duration limit while keeping characters, scenes, props and actions connected across fragments.</p>
<p>Input can be a natural-language screenplay, a standard screenplay or existing storyboard text; the output is a fragment sequence, bilingual (Chinese/English) positive and negative prompts for each fragment, capability-matched model routing results, and an asset plan for character three-view sheets, prop stills and scene anchors. Video generation, stitching and lip-sync alignment are left to downstream tools. Typical uses include batch storyboarding for short-form video, film and television previsualization, and prototyping game cutscenes.</p>
<p>Model adaptation has two layers: the <code>VideoModelType</code> enum covers 8 base models such as Runway Gen-2, Sora, Veo, Pika, Midjourney, Stable and DALL·E; the model capability registry introduced in v0.4.3 further records <code>runway_gen4</code>, <code>kling_3</code>, <code>luma_dream</code>, <code>sora_2</code> and <code>pika_2</code>, capturing maximum duration, image-to-video support, camera control, consistency and style tendencies. <code>AudioModelType</code> covers XTTSv2, AudioLDM_3, Bark, ElevenLabs, Azure TTS and OpenAI TTS, 6 in total.</p>

<h2>Eight-stage Workflow</h2>

<div class="mermaid">flowchart LR
    subgraph Input["Input Layer"]
        A[Raw screenplay&lt;br/&gt;natural language / standard screenplay]
    end
    subgraph Core["Eight business nodes"]
        B[Screenplay parsing&lt;br/&gt;parse_script]
        C[Asset plan&lt;br/&gt;generate_assets]
        D[Shot segmentation&lt;br/&gt;segment_shot]
        E[Fragment splitting&lt;br/&gt;split_video]
        F[Prompt conversion&lt;br/&gt;convert_prompt]
        G[Model routing&lt;br/&gt;route_model]
        H[Quality audit&lt;br/&gt;audit_quality]
        I[Continuity guardian&lt;br/&gt;continuity_check]
    end
    subgraph Output["Output Layer"]
        J[Storyboard sequence + bilingual prompts&lt;br/&gt;+ asset plan + routed models]
    end
    A --&gt; B --&gt; C --&gt; D --&gt; E --&gt; F --&gt; G --&gt; H --&gt; I --&gt; J
    H --&gt;|Issues found| F
    I --&gt;|By issue origin| D
    I --&gt;|By issue origin| E
    I --&gt;|By issue origin| F
    H -.-&gt;|Severe issues| K[Human intervention / error handling]
    I -.-&gt;|Severe issues| K</div>

<p>The eight business nodes correspond to <code>PARSE_SCRIPT</code>, <code>GENERATE_ASSETS</code>, <code>SEGMENT_SHOT</code>, <code>SPLIT_VIDEO</code>, <code>CONVERT_PROMPT</code>, <code>ROUTE_MODEL</code>, <code>AUDIT_QUALITY</code> and <code>CONTINUITY_CHECK</code> in <code>PipelineNode</code>. Outside the diagram there are four control nodes: <code>HUMAN_INTERVENTION</code>, <code>ERROR_HANDLER</code>, <code>LOOP_CHECK</code> and <code>GENERATE_OUTPUT</code>; LangGraph registers 12 nodes in total (<code>END</code> is not a registered node). When the audit finds fixable issues it generates repair parameters and sends them back to the conversion node, and the continuity guardian dynamically routes back to shot segmentation, fragment splitting or prompt conversion according to where the issue originated.</p>
<table>
<thead>
<tr>
<th style="text-align:left">Stage</th>
<th style="text-align:left">Node</th>
<th style="text-align:left">Input → Output</th>
<th style="text-align:left">Key behavior</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Screenplay parsing</td>
<td style="text-align:left"><code>parse_script</code></td>
<td style="text-align:left">Raw text → structured screenplay</td>
<td style="text-align:left">Extracts scenes, characters, dialogue and actions, and reports confidence and style provenance</td>
</tr>
<tr>
<td style="text-align:left">Asset plan</td>
<td style="text-align:left"><code>generate_assets</code></td>
<td style="text-align:left">Contract → asset plan / backfill manifest</td>
<td style="text-align:left">Produces specs for character three-view sheets, prop stills and scene anchors; real image generation is optional</td>
</tr>
<tr>
<td style="text-align:left">Shot segmentation</td>
<td style="text-align:left"><code>segment_shot</code></td>
<td style="text-align:left">Structured screenplay → shot sequence</td>
<td style="text-align:left">Divides shots by content and labels shot size and duration</td>
</tr>
<tr>
<td style="text-align:left">Fragment splitting</td>
<td style="text-align:left"><code>split_video</code></td>
<td style="text-align:left">Shot sequence → video fragments</td>
<td style="text-align:left">Rule-based or LLM splitting that inherits continuity constraints</td>
</tr>
<tr>
<td style="text-align:left">Prompt conversion</td>
<td style="text-align:left"><code>convert_prompt</code></td>
<td style="text-align:left">Fragments → prompts</td>
<td style="text-align:left">Generates bilingual positive prompts, negative prompts and audio prompts for each fragment</td>
</tr>
<tr>
<td style="text-align:left">Model routing</td>
<td style="text-align:left"><code>route_model</code></td>
<td style="text-align:left">Prompts → route plan / adapted package</td>
<td style="text-align:left">Selects models by capability rules and handles image-to-video first frames and camera control</td>
</tr>
<tr>
<td style="text-align:left">Quality audit</td>
<td style="text-align:left"><code>audit_quality</code></td>
<td style="text-align:left">Prompts and routing → audit report</td>
<td style="text-align:left">11 rule checks that output violation entries and repair parameters</td>
</tr>
<tr>
<td style="text-align:left">Continuity guardian</td>
<td style="text-align:left"><code>continuity_check</code></td>
<td style="text-align:left">All-stage artifacts → validation verdict</td>
<td style="text-align:left">Six base checks combined with contract-level validation (structured anchors, cross-block transitions, style drift) and state snapshots; repairs are routed by issue origin</td>
</tr>
</tbody>
</table>

<h2>Core Capabilities</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Capability</th>
<th style="text-align:left">Description</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Screenplay parsing</td>
<td style="text-align:left">Identifies scenes, characters, dialogue and actions; outputs structured elements, parsing confidence and a global style anchor</td>
</tr>
<tr>
<td style="text-align:left">Asset plan</td>
<td style="text-align:left">Produces an <code>AssetPlanDocument</code>: prompts, sizes, viewpoints and usage scope for character three-view sheets, prop stills and scene anchors; by default it only declares the plan and calls no external service</td>
</tr>
<tr>
<td style="text-align:left">Asset manifest binding</td>
<td style="text-align:left">Accepts an <code>AssetManifest</code> (<code>bindings</code> / <code>asset_id_map</code>) to bind declarative <code>asset_id</code> values to real downstream asset references</td>
</tr>
<tr>
<td style="text-align:left">Shot segmentation</td>
<td style="text-align:left">Divides shots by content and labels shot size, duration and main character</td>
</tr>
<tr>
<td style="text-align:left">Dual-path segmentation</td>
<td style="text-align:left">Shots of ≤5.5 seconds map directly to fragments; shots above the threshold are split by the LLM at semantic boundaries; with the LLM disabled, they are divided evenly at roughly 2.5 seconds</td>
</tr>
<tr>
<td style="text-align:left">Prompt engineering</td>
<td style="text-align:left">Generates bilingual Chinese/English positive prompts, negative prompts and audio prompts per fragment, reuses wording across fragments and supports RAG template recall</td>
</tr>
<tr>
<td style="text-align:left">Model routing</td>
<td style="text-align:left">Static capability registry plus yaml rules (5 by default); selects a model by text complexity, consistency requirements, camera motion and style, and outputs <code>RoutePlan</code> and <code>AdaptedPromptPackage</code></td>
</tr>
<tr>
<td style="text-align:left">Quality audit</td>
<td style="text-align:left">11 rule checks: fragment duration, prompt content and length, fragment count, model support, appearance anchor pollution, contract violations, shot size / camera motion consistency, style and lighting conflicts, and asset usage</td>
</tr>
<tr>
<td style="text-align:left">Continuity guardian</td>
<td style="text-align:left">Consistency contract, asset anchors and repair loop: issues are routed back to the matching stage by origin, with up to 3 repair rounds</td>
</tr>
<tr>
<td style="text-align:left">Engineering integration</td>
<td style="text-align:left">13 SDK methods, 17 REST endpoints, 7 MCP tools, plus a task pool, checkpoints and three-layer memory</td>
</tr>
</tbody>
</table>

<h2>Output Structure</h2>
<p>The top level of a task result is <code>task_id</code>, <code>status</code>, <code>success</code> and <code>data</code>; besides <code>instructions</code>, <code>data</code> also contains <code>asset_plan</code>, <code>asset_manifest</code>, <code>asset_generation</code>, <code>audit_report</code>, <code>consistency_contract</code>, <code>continuity_issues</code>, <code>warnings</code> and <code>metadata.quality_gate</code>. Every fragment carries its own model and style fields, so it can be fed to a downstream generation service independently.</p>

```json
{
  "task_id": "HL202603061716542571",
  "status": "completed",
  "success": true,
  "data": {
    "instructions": {
      "metadata": {
        "video_model": "kling_3",
        "audio_model": "XTTSv2",
        "total_prompts": 13
      },
      "project_info": { "total_fragments": 13, "total_duration": 48.0 },
      "fragments": [
        {
          "fragment_id": "frag_001",
          "prompt": "Cinematic wide shot: ...\n\n全景镜头：...",
          "negative_prompt": "cartoon, anime, ...",
          "duration": 4.0,
          "model": "runway_gen2",
          "style": "cinematic realism, ...",
          "audio_prompt": {
            "audio_id": "audio_001",
            "prompt": "Natural rainfall ...",
            "model_type": "AudioLDM_3",
            "voice_type": "narration",
            "previous_audio_id": null
          }
        }
      ],
      "route_plan": {
        "schema_version": "0.4.4",
        "source_model": "runway_gen2",
        "decisions": [
          { "fragment_id": "frag_001", "target_model": "kling_3", "mode": "image_to_video" }
        ]
      },
      "global_settings": { "style_consistency": true }
    },
    "asset_plan": { "schema_version": "0.4.4", "assets": [] },
    "asset_manifest": { "schema_version": "0.4.4", "bindings": [] },
    "metadata": { "quality_gate": "pass" }
  }
}
```

<p><code>project_info</code> summarizes the fragment count and total duration; <code>route_plan</code> records the target model, routing mode and blocked fragments for each fragment; <code>asset_plan</code> holds declarative image-generation instructions, while <code>asset_manifest</code> is the binding result after downstream backfill. <code>prompt</code> is an English description plus a Chinese counterpart; <code>negative_prompt</code> excludes common flaws such as cartoons, deformed hands and watermarks; <code>audio_prompt</code> uses <code>voice_type</code> to distinguish narration from character dialogue and chains context through <code>previous_audio_id</code>. The sample file on disk names the audio field <code>audio_prompt</code>, while the current <code>AIVideoPrompt</code> model names it <code>audio</code>; when writing parsing code, follow the model definition.</p>

<h2>Integration Options</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Option</th>
<th style="text-align:left">Entry point</th>
<th style="text-align:left">Description</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Python SDK</td>
<td style="text-align:left"><code>create_penshot_agent()</code>, <code>PenshotFunction</code></td>
<td style="text-align:left">13 methods, including <code>asset_manifest</code> / <code>asset_manifests</code> parameters; the task pool defaults to 10 concurrent tasks and a queue of 1000</td>
</tr>
<tr>
<td style="text-align:left">REST</td>
<td style="text-align:left"><code>/api/v1</code>, default port 8000</td>
<td style="text-align:left">Built-in FastAPI service with 17 endpoints covering submission, status, results, asset backfill and queue observability</td>
</tr>
<tr>
<td style="text-align:left">Docker</td>
<td style="text-align:left"><code>neotems/penshot</code></td>
<td style="text-align:left">Official image of the REST service with a built-in health check; Compose can start Redis alongside it</td>
</tr>
<tr>
<td style="text-align:left">MCP</td>
<td style="text-align:left"><code>python -m penshot.mcp_server</code></td>
<td style="text-align:left">7 tools with stdio transport by default; <code>breakdown_script</code> accepts <code>asset_manifest</code></td>
</tr>
<tr>
<td style="text-align:left">CLI</td>
<td style="text-align:left"><code>story-shot-agent serve-rest</code></td>
<td style="text-align:left">Starts the REST service after installation, listening on 0.0.0.0:8000 by default</td>
</tr>
</tbody>
</table>
<p>All the entry points above share the same task pool and workflow, so task states and results are identical. For integration details see <a href="/docs/integrations/integration">Integration Guide</a> and <a href="/docs/integrations/mcp">MCP Server</a>; for container deployment see <a href="/docs/getting-started/docker">Docker Deployment</a>.</p>

<h2>Current Limitations</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Limitation</th>
<th style="text-align:left">Description</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Prompts and asset plans only</td>
<td style="text-align:left">No video is generated by default; asset image generation is optional (<code>image_generation.enabled</code> is off by default), and stitching, transitions and lip-sync alignment require external tools</td>
</tr>
<tr>
<td style="text-align:left">Splitting strategy</td>
<td style="text-align:left">Shots of ≤ 5.5 seconds take the rule path and usually become fragments 1:1 without semantic judgement; only shots above the threshold with <code>enable_llm=True</code> go to the LLM, which splits at boundaries such as action pauses and sentence ends; with the LLM disabled, shots are divided evenly at roughly 2.5 seconds</td>
</tr>
<tr>
<td style="text-align:left">Duration validation</td>
<td style="text-align:left">Prompts recommend at least 1.5 seconds per fragment and a total-duration error under 0.5 seconds; the hard validation range in code is 1.0–5.0 seconds, a total deviation above 1 second raises a warning, and above 2 seconds triggers proportional scaling</td>
</tr>
<tr>
<td style="text-align:left">Repair loop</td>
<td style="text-align:left">Both the audit and the continuity check use dynamic repair routing, with up to 3 continuity repair rounds; exceeding the round limit or hitting blocking issues hands the task over to human intervention</td>
</tr>
<tr>
<td style="text-align:left">Execution timeout</td>
<td style="text-align:left">The effective workflow timeout comes from <code>InputState.timeout</code>, 600 seconds by default; <code>config.workflow_timeout=1800</code> is only a fallback when no timeout is passed</td>
</tr>
<tr>
<td style="text-align:left">Split cache</td>
<td style="text-align:left"><code>split_cache</code> is an in-process dict, so replicas each keep their own and cannot share cache hits</td>
</tr>
<tr>
<td style="text-align:left">Redis dependency</td>
<td style="text-align:left">Optional; when unavailable, short-term memory degrades to local files and tasks continue, but memory is not visible across instances</td>
</tr>
</tbody>
</table>
<p>These limitations do not affect the usability of the main “screenplay → storyboard prompts” pipeline, but they are the parts to evaluate before choosing PenShot for production.</p>

<h2>Next Steps</h2>
<ul>
<li><a href="/docs/getting-started/quick-start">Quick Start</a>: install, configure and run your first task.</li>
<li><a href="/docs/core-design/architecture">Architecture</a>: the twelve registered nodes, eight-state decision routing and loop protection.</li>
<li><a href="/docs/core-design/nodes">Workflow Nodes</a>: inputs, rules and graceful degradation for the eight business nodes.</li>
<li><a href="/docs/core-design/consistency">Consistency Strategy</a>: consistency contract, asset anchors and the repair loop.</li>
<li><a href="/docs/core-design/checkpoint">Checkpoints and Recovery</a>: current capabilities for state persistence and task recovery.</li>
</ul>
<p>Source code and packages: <a href="https://github.com/neopen/story-shot-agent">GitHub</a>, <a href="https://pypi.org/project/penshot/">PyPI</a>; for more engineering reviews see <a href="https://pengline.cn">pengline.cn</a>.</p>
