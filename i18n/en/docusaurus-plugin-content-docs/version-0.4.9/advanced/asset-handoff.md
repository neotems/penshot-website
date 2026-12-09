---
title: "Asset Plan and Handoff"
sidebar_label: "Asset Plan and Handoff"
description: "PenShot declarative asset plan and downstream handoff: asset_plan fields, character/prop/scene assets, fragment references semantics, usage scope, asset_manifest backfill, manual asset prompt editing and degradation rules."
keywords: ["asset plan","asset_plan","asset_manifest","asset handoff","character turnaround","scene anchor","prop still","references","usage.fragments","asset_id_map"]
---

<p>By default PenShot calls no text-to-image or text-to-video API. It writes the character turnaround sheets, key props and scene anchors into a <strong>declarative asset plan</strong> (<code>asset_plan</code>); downstream picks an image vendor to generate them, then hands the real references back to PenShot or uses them directly for video generation. This page describes the fields of this handoff mechanism, the two integration modes and the common degradation behaviors.</p>

<blockquote>This page corresponds to the v0.4.9 source. The asset plan only describes "what to generate", not "which model to use". If <code>image.enabled</code> is explicitly turned on or an <code>AssetExecutionAdapter</code> is injected, the asset node can also call the executor to generate images and produce a backfilled manifest; this is off by default, and this page focuses on declarative handoff.</blockquote>

<h2>Understand it in 30 seconds</h2>
<table>
<thead>
<tr><th style="text-align:left">Problem it solves</th><th style="text-align:left">How PenShot handles it</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">Not wanting to be tied to an image vendor</td><td style="text-align:left">Assets are declared as prompts, negative prompts, size and views; no external call is made</td></tr>
<tr><td style="text-align:left">The same character appears in multiple fragments</td><td style="text-align:left">A character yields a single <code>char_001</code> asset, and fragments reuse it through <code>references</code></td></tr>
<tr><td style="text-align:left">Downstream will rename assets or move to different storage</td><td style="text-align:left">Use <code>asset_id_map</code> to build a "canonical ID → actual ID" mapping; <code>asset_id</code> itself stays unchanged</td></tr>
<tr><td style="text-align:left">Not wanting to generate every asset</td><td style="text-align:left"><code>usage.fragments</code> marks which fragments use each asset, so assets can be generated on demand</td></tr>
<tr><td style="text-align:left">Prompts need manual fixes</td><td style="text-align:left">In the human intervention node, select <code>[7] EDIT_ASSET</code>; after editing, the flow returns to the asset node and rebuilds</td></tr>
<tr><td style="text-align:left">Wanting to re-route after assets are generated</td><td style="text-align:left">Submit the <code>asset_manifest</code> with the next task and PenShot resolves the real references</td></tr>
</tbody>
</table>

<h2>Quick start: one run, consumed downstream</h2>
<p>Start with the "direct consumption" mode: run PenShot once, read <code>asset_plan</code> to generate assets, then call the video service according to <code>route_plan.adapted_packages[].references</code>.</p>


```python
from penshot.api import create_penshot_agent

agent = create_penshot_agent()
result = agent.breakdown_script(script_text)
data = result.data

plan = data["asset_plan"]
instructions = data["instructions"]
generated = {}

# 1) Generate only assets that have not been backfilled yet
for asset in plan["assets"]:
    if asset["status"] != "pending":
        continue
    generated[asset["asset_id"]] = image_service.generate(
        prompt=asset["image_prompt"],
        negative_prompt=asset["negative_prompt"],
        size=asset["size"],
        seed=asset["consistency"]["seed"],
    )

# 2) Only references with as_first_frame=true are used as the image-to-video first frame
for package in instructions["route_plan"]["adapted_packages"]:
    first = next(
        (ref for ref in package["references"] if ref["as_first_frame"]),
        None,
    )
    if first is None:
        video_service.text_to_video(package["prompt"])
        continue

    first_frame = generated.get(first["asset_id"])
    if not first_frame:
        # Asset not ready: keep the declarative prompt and fall back to text-to-video
        video_service.text_to_video(package["prompt"])
        continue

    video_service.image_to_video(
        prompt=package["prompt"],
        first_frame=first_frame,
        duration=package["duration"],
    )
```


<p>A complete, runnable example that needs no LLM / image / video keys: <code>examples/sdk/08_asset_handoff.py</code>.</p>

<h2>What you get in the output</h2>
<table>
<thead>
<tr><th style="text-align:left">Path</th><th style="text-align:left">Content</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>data.asset_plan</code></td><td style="text-align:left">Asset plan document: declarative image-generation instructions for character turnaround sheets, props and scenes</td></tr>
<tr><td style="text-align:left"><code>data.instructions.asset_plan</code></td><td style="text-align:left">Inline copy of the same asset plan inside the instruction set</td></tr>
<tr><td style="text-align:left"><code>data.instructions.route_plan.adapted_packages[]</code></td><td style="text-align:left">Routing result for each fragment, the model-adapted prompt and the generation mode</td></tr>
<tr><td style="text-align:left"><code>…adapted_packages[].references[]</code></td><td style="text-align:left">Asset references the fragment needs: canonical ID, view, and whether it is the first frame</td></tr>
<tr><td style="text-align:left"><code>…adapted_packages[].image_prompt</code></td><td style="text-align:left">Text-to-image prompt for the fragment's first frame (the static snapshot before motion begins)</td></tr>
<tr><td style="text-align:left"><code>…adapted_packages[].first_frame_instruction</code></td><td style="text-align:left">Instruction for downstream on generating or using the first frame</td></tr>
<tr><td style="text-align:left"><code>data.asset_manifest</code></td><td style="text-align:left">The parsed manifest if this submission carried a backfilled one; otherwise empty</td></tr>
<tr><td style="text-align:left"><code>data.instructions.asset_manifest</code></td><td style="text-align:left">Inline copy of the same backfilled manifest</td></tr>
</tbody>
</table>


<div class="mermaid">flowchart LR
    PS[PenShot workflow] --&gt; AP[asset_plan&lt;br/&gt;declarative image instructions]
    AP --&gt; IMG[Downstream image service&lt;br/&gt;characters/props/scenes]
    IMG --&gt; REF[references&lt;br/&gt;asset_id + as_first_frame]
    REF --&gt; VID[Downstream video service&lt;br/&gt;text-to-video / image-to-video]
    IMG -.-&gt;|Optional backfill| MF[asset_manifest&lt;br/&gt;bindings + asset_id_map]
    MF -.-&gt;|Next task| PS</div>


<h2>asset_plan: declarative image-generation instructions</h2>
<p>The asset plan is produced by the asset node and contains a global style anchor plus a set of <code>AssetSpec</code> entries. All statuses default to <code>pending</code>, and no external call is triggered.</p>


```json
{
  "schema_version": "0.4.4",
  "task_id": "t1",
  "script_id": "s1",
  "style_anchor": {
    "genre": "neo-noir",
    "description": "cinematic, moody lighting"
  },
  "assets": [
    {
      "asset_id": "char_001",
      "asset_type": "character_sheet",
      "owner_name": "林然",
      "image_prompt": "character reference sheet of 林然, front view, side view and back view, ...",
      "negative_prompt": "multiple characters, duplicate faces, ...",
      "size": "1024x1024",
      "views": ["front", "side", "back"],
      "usage": {
        "characters": ["林然"],
        "scenes": [],
        "fragments": []
      },
      "consistency": {
        "identity_lock": true,
        "preferred_view": "front",
        "seed": null
      },
      "status": "pending",
      "asset_ref": ""
    }
  ]
}
```


<table>
<thead>
<tr><th style="text-align:left">Asset type</th><th style="text-align:left">Content</th><th style="text-align:left">Downstream use</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>character_sheet</code></td><td style="text-align:left">Front, side and back character turnaround sheet, <code>identity_lock=true</code></td><td style="text-align:left">Identity reference, not used as a first frame</td></tr>
<tr><td style="text-align:left"><code>prop</code></td><td style="text-align:left">Still frame of a key prop, optionally with <code>state_variants</code></td><td style="text-align:left">Prop appearance and state reference</td></tr>
<tr><td style="text-align:left"><code>scene</code></td><td style="text-align:left">Scene anchor still frame (location, time, weather)</td><td style="text-align:left">The only asset type that can serve as an image-to-video first frame</td></tr>
</tbody>
</table>

<p><code>status</code> has four values: <code>pending</code> means prompts only, waiting for downstream generation; <code>generated</code> means real references have been backfilled; <code>failed</code> means generation failed; <code>skipped</code> means a usable asset already exists and this one was skipped. Status changes only affect downstream decisions and never make the main flow throw.</p>

<h2>Fragment references: three roles</h2>
<p>After routing completes, every fragment carries <code>references</code>. A reference only describes "which asset is needed and what it is used for"; it does not mean the asset has been generated.</p>

<table>
<thead>
<tr><th style="text-align:left">role</th><th style="text-align:left">Source asset</th><th style="text-align:left">as_first_frame</th><th style="text-align:left">Semantics</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>identity_reference</code></td><td style="text-align:left">Character turnaround sheet</td><td style="text-align:left"><code>false</code></td><td style="text-align:left">Locks character identity; not used directly as a first frame</td></tr>
<tr><td style="text-align:left"><code>first_frame</code></td><td style="text-align:left">Scene anchor</td><td style="text-align:left"><code>true</code></td><td style="text-align:left">The only first-frame source for image-to-video</td></tr>
<tr><td style="text-align:left"><code>prop</code></td><td style="text-align:left">Prop still frame</td><td style="text-align:left"><code>false</code></td><td style="text-align:left">Prop appearance and state reference</td></tr>
</tbody>
</table>

<p>Three hard rules:</p>
<ul>
<li><code>references[].asset_id</code> is always PenShot's canonical ID; downstream renames must go through <code>asset_id_map</code> and must not modify this value;</li>
<li>Only references with <code>as_first_frame=true</code> are suitable as a video first frame; character turnaround sheets and prop still frames no longer carry first-frame duty;</li>
<li><code>asset_ref</code> carries only "the backfilled scene first-frame reference" and never stores the real image address of a character turnaround sheet.</li>
</ul>

<h2>Usage scope and quality validation</h2>
<p><code>usage.fragments</code> is the asset's usage scope. When routing ends it is backfilled from fragment protagonists, scene locations and the scenes in which props appear, and it is forced to include the fragments explicitly referenced in <code>route_plan</code>; the reference set must be a subset of the usage scope.</p>

<table>
<thead>
<tr><th style="text-align:left">Field</th><th style="text-align:left">Meaning</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>usage.characters</code></td><td style="text-align:left">Names of the characters that use this asset</td></tr>
<tr><td style="text-align:left"><code>usage.scenes</code></td><td style="text-align:left">Scene locations that use this asset</td></tr>
<tr><td style="text-align:left"><code>usage.fragments</code></td><td style="text-align:left">IDs of the fragments that use this asset; the main basis for on-demand generation</td></tr>
</tbody>
</table>

<p>The quality review checks whether fragment references fall within the usage scope. When a fragment references an undeclared asset it is recorded as <code>asset_usage_missing</code> (major), and the warning carries both <code>fragment_id</code> and <code>asset_id</code> so it can be located directly. Props additionally get a "text mention + scene constraint" check, so irrelevant props are not attached to a fragment.</p>

<h2>Mode B: backfill asset_manifest</h2>
<p>If downstream wants PenShot to re-resolve first-frame references after generating assets, it can build a backfilled manifest and submit it with the next task.</p>


```json
{
  "schema_version": "0.4.4",
  "task_id": "t1",
  "bindings": [
    {
      "asset_id": "ds_char_001",
      "view": "front",
      "asset_ref": "/cdn/ds_char_001_front.png",
      "model": "flux-pro",
      "seed": null,
      "checksum": "",
      "source": "downstream_image_service",
      "revision": 1
    }
  ],
  "asset_id_map": {
    "char_001": "ds_char_001"
  }
}
```


<p>Submission works the same as an ordinary task, with one extra parameter:</p>


```text
agent.breakdown_script(script_text, asset_manifest=manifest)

# Batch tasks map by script index; an individual entry may be None
agent.batch_breakdown(scripts, asset_manifests=[manifest_1, None])
```



```http
POST /api/v1/storyboard
Content-Type: application/json

{
  "script": "剧本内容",
  "language": "zh",
  "asset_manifest": {
    "schema_version": "0.4.4",
    "bindings": [
      {"asset_id": "ds_char_001", "asset_ref": "/cdn/ds_char_001_front.png"}
    ],
    "asset_id_map": {"char_001": "ds_char_001"}
  }
}
```


<p>The MCP <code>breakdown_script</code> tool likewise declares an <code>asset_manifest</code> parameter. Manifest parsing follows this order:</p>

<table>
<thead>
<tr><th style="text-align:left">Rule</th><th style="text-align:left">Behavior</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">ID resolution</td><td style="text-align:left">First map to the downstream actual ID via <code>asset_id_map</code>, then fall back to the canonical ID</td></tr>
<tr><td style="text-align:left">Manifest takes precedence</td><td style="text-align:left">When downstream supplies a manifest, manifest references take precedence over any <code>asset_ref</code> already in the contract</td></tr>
<tr><td style="text-align:left">Version marking</td><td style="text-align:left">The current consumer does not reject a manifest because of a different <code>schema_version</code>; the field structure must still match <code>0.4.4</code></td></tr>
<tr><td style="text-align:left">Unknown asset ID</td><td style="text-align:left">The error is recorded, but only the corresponding binding is skipped</td></tr>
<tr><td style="text-align:left">Local reference unavailable</td><td style="text-align:left">When a <code>file://</code> file is missing or the checksum does not match, the asset stays <code>pending</code> and the reason is recorded, so a broken reference never enters the contract</td></tr>
<tr><td style="text-align:left">Explicit empty reference</td><td style="text-align:left">When the manifest declares the asset but <code>asset_ref</code> is empty, the first-frame reference stays empty and no old reference is restored</td></tr>
</tbody>
</table>

<p>The manifest also accepts a form that carries the binding list directly in the <code>assets</code> field; as long as there is no <code>bindings</code>, <code>assets</code> is parsed as the binding array.</p>

<h2>Manual asset prompt editing</h2>
<p>When the workflow reaches the human intervention node and an asset plan already exists, the interface lists a prompt summary for each asset. After selecting <code>[7] EDIT_ASSET</code> you can edit by index:</p>

<table>
<thead>
<tr><th style="text-align:left">Editable field</th><th style="text-align:left">Description</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>image_prompt</code></td><td style="text-align:left">Positive prompt for the character turnaround sheet, prop or scene</td></tr>
<tr><td style="text-align:left"><code>negative_prompt</code></td><td style="text-align:left">The corresponding negative prompt</td></tr>
</tbody>
</table>

<p>Once the edit takes effect, five things happen in order:</p>
<ol>
<li>The change is written back to <code>asset_plan</code> and the global contract immediately;</li>
<li>The asset's old <code>asset_ref</code> is cleared and <code>status</code> returns to <code>pending</code>;</li>
<li>The corresponding <code>bindings</code> and <code>asset_id_map</code> entries in the backfilled manifest are removed, so the old image is not used any further;</li>
<li>The workflow returns to <code>GENERATE_ASSETS</code> to rebuild the asset plan, then continues with segmentation and prompt conversion;</li>
<li>The edit record is written to <code>execution.asset_prompt_edits</code>, and the asset <code>metadata</code> records <code>human_edited</code>, <code>edit_source</code> and <code>edit_revision</code>.</li>
</ol>

<p>When there is no asset plan or nothing was edited, <code>EDIT_ASSET</code> automatically falls back to <code>CONTINUE</code> and never gets the flow stuck.</p>

<h2>Downstream overrides and provenance</h2>
<p>Before calling the video service, downstream may modify prompts or switch the target model, but it must use the allowlisted interface and keep provenance information.</p>


```python
from penshot.neopen.agent.model_adapter import PromptOverride, apply_overrides

apply_overrides(
    adapted_packages,
    [
        PromptOverride(
            target_id="f1",
            field="prompt",
            value="Lin Ran steps into the alley, neon reflections",
            source="downstream_repair",
            revision_id="rev-42",
        )
    ],
)
```


<table>
<thead>
<tr><th style="text-align:left">Allowed overrides</th><th style="text-align:left">Not overridable</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>prompt</code>, <code>negative_prompt</code>, <code>image_prompt</code>, <code>first_frame_instruction</code>, <code>style</code>, <code>camera</code>, <code>target_model</code></td><td style="text-align:left"><code>asset_id</code>, <code>asset_ref</code>, <code>references</code></td></tr>
</tbody>
</table>

<p>Every override writes <code>revision_id</code>, <code>revision_source</code>, <code>parent_id</code> and an incrementing <code>revision</code>, forming a traceable revision chain. Renaming an asset must go through <code>asset_id_map</code>; IDs must never be silently replaced inside a prompt package.</p>

<h2>Degradation and troubleshooting</h2>
<table>
<thead>
<tr><th style="text-align:left">Symptom</th><th style="text-align:left">Actual behavior and suggested action</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">An asset stays <code>pending</code></td><td style="text-align:left">Normal state: only prompts are declared and the main flow is not blocked. Downstream can simply generate from <code>image_prompt</code></td></tr>
<tr><td style="text-align:left">A high-consistency or key-text fragment lacks a character asset</td><td style="text-align:left">That fragment falls back to <code>text_to_video</code>, avoiding frames generated without identity constraints</td></tr>
<tr><td style="text-align:left">The manifest version number differs</td><td style="text-align:left">The current version does not validate the version number and still parses by <code>bindings</code>; make sure the field structure matches <code>0.4.4</code></td></tr>
<tr><td style="text-align:left">Still <code>pending</code> after backfill</td><td style="text-align:left">Check whether <code>bindings[].asset_id</code> hits <code>asset_id_map</code>; for local file references also check the file and the checksum</td></tr>
<tr><td style="text-align:left">A fragment references a nonexistent asset</td><td style="text-align:left">References to an undeclared <code>asset_id</code> are ignored during review; a missing usage scope is recorded as <code>asset_usage_missing</code></td></tr>
<tr><td style="text-align:left">The first frame is always empty</td><td style="text-align:left">Confirm the fragment has a scene reference with <code>as_first_frame=true</code> and that the manifest has backfilled that scene asset</td></tr>
</tbody>
</table>

<h2>Verification and source</h2>

```bash
# Downstream integration example (runs offline)
python examples/sdk/08_asset_handoff.py

# Related unit tests
pytest tests/unit/test_asset_generator.py \
       tests/unit/test_image_to_video_routing.py \
       tests/unit/test_asset_manifest_plumbing.py \
       tests/unit/test_asset_prompt_edit.py \
       tests/unit/test_route_model.py -q
```


<table>
<thead>
<tr><th style="text-align:left">Capability</th><th style="text-align:left">Source location</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">Asset plan and backfill models</td><td style="text-align:left"><code>src/penshot/neopen/agent/asset_generator/asset_models.py</code></td></tr>
<tr><td style="text-align:left">Asset agent and state handling</td><td style="text-align:left"><code>src/penshot/neopen/agent/asset_generator/asset_generator_agent.py</code></td></tr>
<tr><td style="text-align:left">Optional executor extension point</td><td style="text-align:left"><code>src/penshot/neopen/agent/asset_generator/execution_adapter.py</code></td></tr>
<tr><td style="text-align:left">Image-to-video reference resolution</td><td style="text-align:left"><code>src/penshot/neopen/agent/model_adapter/image_to_video.py</code></td></tr>
<tr><td style="text-align:left">Downstream overrides and provenance</td><td style="text-align:left"><code>src/penshot/neopen/agent/model_adapter/model_models.py</code></td></tr>
<tr><td style="text-align:left">Workflow output and backfill</td><td style="text-align:left"><code>src/penshot/neopen/agent/workflow/workflow_nodes.py</code></td></tr>
</tbody>
</table>

<p>For how assets become first frames and when the flow falls back to text-to-video see <a href="/docs/advanced/first-frame">First Frame and Image-to-Video</a>; for how the target model is chosen see <a href="/docs/advanced/model-routing">Model Routing</a>; for asset anchors in the contract see <a href="/docs/core-design/consistency">Consistency Strategy</a>.</p>
