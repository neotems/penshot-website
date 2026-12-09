---
title: "First Frame and Image-to-Video"
sidebar_label: "First Frame and Image-to-Video"
description: "PenShot first frame and image-to-video: two-stage trigger conditions, first-frame prompt assembly order, static frame versus motion splitting, asset reference roles, scene anchor replacement and blocking, Gate 1 checks, and how downstream code consumes the result."
keywords: ["first frame","image-to-video","image_to_video","image_prompt","motion_prompt","first_frame_instruction","scene anchor","key text","Gate 1","static frame"]
---

<p>When a fragment needs a stable character identity, or the frame must show clearly readable text, direct text-to-video is often not controllable enough. PenShot switches such fragments to <strong>two-stage generation</strong>: generate a static first frame first, then use it to drive the video. Identity, composition and text are all locked during the first-frame stage, and the video model only handles motion.</p>

<blockquote>This page corresponds to the v0.4.9 source. PenShot only outputs first-frame prompts, motion prompts and asset references; it does not call image or video APIs.</blockquote>

<h2>Understand it in 30 seconds</h2>
<table>
<thead>
<tr><th style="text-align:left">Problem</th><th style="text-align:left">How two-stage generation handles it</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">Character features drift easily</td><td style="text-align:left">Use the character turnaround sheet as the identity reference, then hard-code appearance anchors in the first frame</td></tr>
<tr><td style="text-align:left">Signs, subtitles and letter text come out blurry</td><td style="text-align:left">Route key-text fragments through "generate the image first, then animate it" so text is rendered during the static stage</td></tr>
<tr><td style="text-align:left">The first frame absorbs later motion</td><td style="text-align:left">Split the description into a "static frame" and a "motion sequence" by motion cues; the first frame keeps only the former</td></tr>
<tr><td style="text-align:left">A pure sound-effect fragment has no first-frame content</td><td style="text-align:left">Strip non-visual clauses such as broadcasts and voice-over, and fall back to an empty shot when necessary</td></tr>
<tr><td style="text-align:left">Fragment scene and first-frame asset do not match</td><td style="text-align:left">Replace the scene asset automatically on a unique match; block the fragment for manual handling when no unique match exists</td></tr>
</tbody>
</table>

<h2>Quick start: decide on and consume the first frame</h2>

```python
from penshot.api import create_penshot_agent

result = create_penshot_agent().breakdown_script(script_text)
route_plan = result.data["instructions"]["route_plan"]

for package in route_plan["adapted_packages"]:
    if package["fragment_id"] in route_plan["blocked_fragments"]:
        continue

    if package["mode"] != "image_to_video":
        video_service.text_to_video(package["prompt"], duration=package["duration"])
        continue

    # 只有 as_first_frame=true 的引用是首帧，角色三视图不是
    first = next(
        (ref for ref in package["references"] if ref["as_first_frame"]),
        None,
    )
    frame = generated.get(first["asset_id"]) if first else None
    if not frame:
        # 场景首帧还没回填：按 image_prompt 现生成一张
        frame = image_service.generate(prompt=package["image_prompt"])

    video_service.image_to_video(
        prompt=package["motion_prompt"] or package["prompt"],
        first_frame=frame,
        duration=package["duration"],
    )
```


<p>If downstream does not generate first frames itself, it can also execute <code>first_frame_instruction</code> directly; that instruction already spells out whether to generate the frame first or use an existing one.</p>

<h2>Which fragments use two-stage generation</h2>
<p>The routing node decides on two-stage generation before selecting the model by rule. Any one of the following conditions triggers it:</p>

<table>
<thead>
<tr><th style="text-align:left">Condition</th><th style="text-align:left">How it is decided</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">Key text</td><td style="text-align:left">The prompt explicitly requires readable text, such as subtitles, shop names, letters, newspapers or handwritten addresses; signs and plaques that only set the mood do not count</td></tr>
<tr><td style="text-align:left">Character appearance anchors</td><td style="text-align:left">The fragment's protagonist has <code>appearance_anchors</code> registered in the global contract</td></tr>
<tr><td style="text-align:left">Scene anchor coverage</td><td style="text-align:left">The scene the fragment belongs to already has a matching scene asset, providing a usable first-frame visual anchor</td></tr>
</tbody>
</table>

<p>When only appearance anchors exist, with neither key text nor a scene first frame, the contract must also declare the character's turnaround sheet; otherwise the identity constraint cannot be honored and the fragment stays on text-to-video. Note that "declared" is not the same as "generated": a character asset in <code>pending</code> status can also support two-stage generation, and downstream is responsible for generating it.</p>

<p>Text detection uses a fixed vocabulary: for Chinese it includes "文字、字迹、字样、写着、地址、手写、字幕、店名、海报、书名、报纸、书信、标题"; for English it matches whole words <code>text</code>, <code>readable</code>, <code>address</code>, <code>handwriting</code>, <code>subtitle</code>, <code>newspaper</code>, <code>poster</code>, <code>menu</code>, <code>title</code>. Signs, plaques and screens no longer trigger on their own when they appear as scene objects; only an explicit requirement to show the text on them (写着 / 字样 / 店名) counts. English matching respects word boundaries so that <code>texture</code> and <code>context</code> are not mistaken for text requirements.</p>


<div class="mermaid">flowchart LR
    F[Fragment prompt] --&gt; T{Key text?}
    T --&gt;|Yes| I2V[Two-stage generation]
    T --&gt;|No| A{Character appearance anchor?}
    A --&gt;|Yes| C{Scene first frame or character turnaround?}
    C --&gt;|Yes| I2V
    C --&gt;|No| T2V[Text-to-video]
    A --&gt;|No| S{Scene anchor coverage?}
    S --&gt;|Yes| I2V
    S --&gt;|No| T2V</div>


<h2>How the first-frame prompt is assembled</h2>
<p>The first-frame builder assembles the first-frame prompt in a fixed order. This differs from the "studio turnaround" structure of the character turnaround sheet, so turnaround prompts are never reused directly.</p>

<table>
<thead>
<tr><th style="text-align:left">Order</th><th style="text-align:left">Content</th><th style="text-align:left">Source</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">1</td><td style="text-align:left">Shot size phrase, such as <code>medium shot</code>, <code>close-up shot</code></td><td style="text-align:left">Structured camera parameters first, then the fragment shot size, defaulting to medium shot</td></tr>
<tr><td style="text-align:left">2</td><td style="text-align:left">Character plus whitelisted appearance anchors, such as <code>medium shot of 林然 (发型: ..., 服装: ...)</code></td><td style="text-align:left">Fragment protagonist + contract character anchors</td></tr>
<tr><td style="text-align:left">3</td><td style="text-align:left">Scene location, such as <code>at 小巷</code></td><td style="text-align:left">Scene the fragment belongs to</td></tr>
<tr><td style="text-align:left">4</td><td style="text-align:left">Time, such as <code>night lighting</code></td><td style="text-align:left">Scene <code>time_of_day</code></td></tr>
<tr><td style="text-align:left">5</td><td style="text-align:left">Weather; neutral weather such as sunny is not restated</td><td style="text-align:left">Scene <code>weather</code></td></tr>
<tr><td style="text-align:left">6</td><td style="text-align:left">Static frame before the motion begins</td><td style="text-align:left">Cleaned fragment description</td></tr>
<tr><td style="text-align:left">7</td><td style="text-align:left">Style anchors</td><td style="text-align:left">Global contract style</td></tr>
</tbody>
</table>

<p>Illustrative output (appearance values are examples):</p>


```text
medium shot of 林然 (发型: 黑色短发, 服装: 黑色西装),
at 小巷, night lighting, rain,
林然站在霓虹灯下,
neo-noir, cinematic, moody lighting
```


<p>If there is no visual content at all after cleaning, the first frame appends <code>empty scene, no people</code> so that the frame does not consist solely of sound description. Pure broadcast and pure voice-over fragments usually end up here.</p>

<h2>Static frame and motion sequence</h2>
<p>The first frame can only carry the image from before the motion starts; otherwise the text model and the video model receive contradictory information. The builder splits the fragment description into two parts:</p>

<table>
<thead>
<tr><th style="text-align:left">Output field</th><th style="text-align:left">Content</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>image_prompt</code></td><td style="text-align:left">Shot size, character, scene, weather and the static content before the first motion cue</td></tr>
<tr><td style="text-align:left"><code>motion_prompt</code></td><td style="text-align:left">The motion sequence starting at the first motion cue, used by image-to-video to drive the picture</td></tr>
</tbody>
</table>

<p>Temporal sequence words such as "驶入、打开、回头、关门、转身、抬头、渐黑、随后、然后" trigger the split; negated expressions such as "没有回头" are recognized as a static state and are not split incorrectly. Content inside dialogue quotes is not affected by punctuation-based splitting; pure audio clauses such as broadcasts, voice-over and sound effects are removed whole sentences at a time; camera-move descriptions such as "固定镜头" and "镜头越过肩膀" are also removed, because the shot size is already expressed in the first segment.</p>

<p>Example: the fragment description "林然站在霓虹灯下，雨水顺着伞沿落下，随后他转身走进小巷". The first motion cue is "落下", so the static frame keeps only "林然站在霓虹灯下" and everything after it goes into <code>motion_prompt</code>. If the fragment itself begins with motion, the static frame is empty and the first frame is made up of the shot size, character and scene.</p>

<h2>The three roles of asset references</h2>
<table>
<thead>
<tr><th style="text-align:left">role</th><th style="text-align:left">as_first_frame</th><th style="text-align:left">required</th><th style="text-align:left">Purpose</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>identity_reference</code></td><td style="text-align:left"><code>false</code></td><td style="text-align:left"><code>true</code></td><td style="text-align:left">Character turnaround sheet; locks identity and is not used directly as the first frame</td></tr>
<tr><td style="text-align:left"><code>first_frame</code></td><td style="text-align:left"><code>true</code></td><td style="text-align:left"><code>true</code></td><td style="text-align:left">Scene anchor; the only source of the first frame for image-to-video</td></tr>
<tr><td style="text-align:left"><code>prop</code></td><td style="text-align:left"><code>false</code></td><td style="text-align:left"><code>false</code></td><td style="text-align:left">Prop still frame with an optional <code>state</code> (such as crumpled, balled)</td></tr>
</tbody>
</table>

<p>First-frame semantics carry three hard constraints:</p>
<ul>
<li>Only references with <code>as_first_frame=true</code> are used as the first frame; character turnaround sheets and prop still frames no longer carry first-frame responsibility;</li>
<li><code>references[].asset_id</code> is always the canonical PenShot ID; downstream renames must go through <code>asset_id_map</code>;</li>
<li><code>asset_ref</code> only carries scene first-frame references from the downstream manifest, never writes the image URL of a character turnaround sheet, and never falls back to the old reference in the contract.</li>
</ul>

<h2>The two forms of first_frame_instruction</h2>
<table>
<thead>
<tr><th style="text-align:left">Scenario</th><th style="text-align:left">Instruction</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">The manifest already has a scene first frame</td><td style="text-align:left"><code>Use reference image {asset_ref} as the first frame; animate: {动作序列}</code></td></tr>
<tr><td style="text-align:left">The scene first frame is not yet available</td><td style="text-align:left"><code>Generate first frame with prompt: {image_prompt}; then use it as the first frame and animate: {动作序列}</code></td></tr>
<tr><td style="text-align:left">Routing switched to image-to-video without fragment-level first-frame construction</td><td style="text-align:left"><code>first_frame_instruction</code> equals <code>image_prompt</code> directly, and the motion sequence is carried by <code>motion_prompt</code></td></tr>
</tbody>
</table>

<p>The second form is a declarative instruction: PenShot does not generate images, it only hands downstream the complete "generate first, then drive" steps. If downstream already has its own first-frame generation strategy, it can ignore this text and use <code>image_prompt</code> and <code>motion_prompt</code> directly.</p>

<h2>Scene anchoring: automatic replacement and blocking</h2>
<p>The scene a fragment belongs to is resolved as "fragment → shot → contract scene", but the text may explicitly name a different location. When the first-frame asset and the textual scene disagree, the router runs a deterministic check; content inside dialogue quotes does not take part in the check, and the scene location vocabulary covers common Chinese and English aliases and synonyms. Words of the same family for one location (such as 咖啡店 / 咖啡厅 / 咖啡馆, 街角 / 街景) are matched together, so a correct location is not judged as a conflict and used to block the fragment.</p>

<table>
<thead>
<tr><th style="text-align:left">Decision</th><th style="text-align:left">Handling</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">The text mentions the current first-frame scene</td><td style="text-align:left">No action; keep the original asset</td></tr>
<tr><td style="text-align:left">Only another scene asset matches</td><td style="text-align:left"><code>auto_replace</code>: replace the first-frame asset, rebuild <code>image_prompt</code> for the new scene, and write a warning</td></tr>
<tr><td style="text-align:left">Multiple scene assets match</td><td style="text-align:left"><code>ambiguous</code>: <code>status=needs_manual_fix</code>, and the fragment enters the blocked list</td></tr>
<tr><td style="text-align:left">Other scene words appear but no matching asset exists</td><td style="text-align:left"><code>no_asset</code>: also blocked, waiting for a manually specified scene</td></tr>
</tbody>
</table>

<p>On automatic replacement the first-frame prompt must come from the same source as the replaced asset; otherwise you get the contradiction of "the asset is a classroom while the prompt says corridor". Blocked fragments appear in <code>route_plan.blocked_fragments</code>, and downstream must not put them into the render queue.</p>

<h2>Checks during routing</h2>
<p>After routing completes, Gate 1 runs structural and logical checks on the prompt packages, and the asset constraint check adds clothing degradation requirements. Fragment-level issues are written to <code>package.warnings</code> and set <code>requires_special_attention</code>; cross-fragment issues are written to <code>route_plan.warnings</code>. These warnings do not block rendering by default; only a scene anchoring failure changes the status to <code>needs_manual_fix</code>.</p>

<table>
<thead>
<tr><th style="text-align:left">Check</th><th style="text-align:left">Decision</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">First-frame staticness</td><td style="text-align:left"><code>image_prompt</code> must not contain motion cues; otherwise it warns "the first-frame prompt contains a motion sequence"</td></tr>
<tr><td style="text-align:left">Key text evidence</td><td style="text-align:left">The first frame of a key-text fragment must explicitly require readable text</td></tr>
<tr><td style="text-align:left">Shot size consistency</td><td style="text-align:left">The structured shot size must match the shot size of the source shot</td></tr>
<tr><td style="text-align:left">Duration convergence</td><td style="text-align:left">When the fragment duration is capped by the target model limit, this is reported faithfully</td></tr>
<tr><td style="text-align:left">Dialogue language</td><td style="text-align:left">The dialogue language in the video prompt should match the language of the lines</td></tr>
<tr><td style="text-align:left">Prop reference completeness</td><td style="text-align:left">The reference set and <code>usage.fragments</code> must be subsets of each other; both missing and out-of-range entries raise warnings</td></tr>
<tr><td style="text-align:left">Clothing degradation</td><td style="text-align:left">When key clothing fields of a character are missing, referencing fragments must degrade to silhouette or back view, and this is written to <code>degraded_assets</code></td></tr>
</tbody>
</table>

<h2>Troubleshooting common issues</h2>
<table>
<thead>
<tr><th style="text-align:left">Symptom</th><th style="text-align:left">Cause and handling</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>image_prompt</code> still contains "转身、走进"</td><td style="text-align:left">The motion cue was not recognized or sits inside a negated structure; adjust the fragment description so the static image precedes the motion</td></tr>
<tr><td style="text-align:left">Appearance anchors exist but text-to-video is still used</td><td style="text-align:left">The contract has no turnaround asset for that character and the fragment has no scene first frame; first confirm the asset plan includes the character</td></tr>
<tr><td style="text-align:left">The fragment is blocked</td><td style="text-align:left">The textual scene cannot be uniquely matched to a first-frame asset; check the candidate scenes in <code>warnings</code> and specify one manually or add a scene asset</td></tr>
<tr><td style="text-align:left">The first frame is an empty shot</td><td style="text-align:left">The fragment only contains broadcast, sound effects or voice-over with nothing to put on screen; this is the fallback behavior, so add visual description</td></tr>
<tr><td style="text-align:left"><code>asset_ref</code> is empty</td><td style="text-align:left">The manifest has not been filled in with the scene first frame, or the manifest declares the asset with an empty reference; generate one from <code>image_prompt</code> or submit a new <code>asset_manifest</code></td></tr>
<tr><td style="text-align:left">A key-text fragment has no text evidence</td><td style="text-align:left">The first-frame prompt lacks text requirements such as subtitles or shop names; state explicitly in the script or prompt which text must be shown</td></tr>
</tbody>
</table>

<h2>Verification and source</h2>

```bash
pytest tests/unit/test_image_to_video_routing.py \
       tests/unit/test_first_frame_prompt_clean.py \
       tests/unit/test_first_frame_and_usage.py -q
```


<table>
<thead>
<tr><th style="text-align:left">Capability</th><th style="text-align:left">Source location</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">Two-stage decision and reference attachment</td><td style="text-align:left"><code>src/penshot/neopen/agent/model_adapter/image_to_video.py</code></td></tr>
<tr><td style="text-align:left">First-frame prompt, motion splitting, scene validation</td><td style="text-align:left"><code>src/penshot/neopen/agent/model_adapter/first_frame_builder.py</code></td></tr>
<tr><td style="text-align:left">Gate 1 checks</td><td style="text-align:left"><code>src/penshot/neopen/agent/model_adapter/quality_gate.py</code></td></tr>
<tr><td style="text-align:left">Routing and mode switching</td><td style="text-align:left"><code>src/penshot/neopen/agent/model_adapter/model_router.py</code></td></tr>
<tr><td style="text-align:left">Downstream handoff example</td><td style="text-align:left"><code>examples/sdk/08_asset_handoff.py</code></td></tr>
</tbody>
</table>

<p>For how assets are generated and filled back, see <a href="/docs/advanced/asset-handoff">Asset Plan and Handoff</a>; for how models are selected, see <a href="/docs/advanced/model-routing">Model Routing</a>; for appearance anchors in the consistency contract, see <a href="/docs/core-design/consistency">Consistency Strategy</a>.</p>
