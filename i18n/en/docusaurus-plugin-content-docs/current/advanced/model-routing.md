---
title: "Model Routing"
sidebar_label: "Model Routing"
description: "PenShot model routing: capability table for the five video models, deterministic routing features, rule priority, fallback strategy, route_plan structure, model-specific prompt adaptation and configuration extension."
keywords: ["model routing","route_plan","ModelCapability","Runway Gen-4","Kling 3","Sora 2","Luma Dream","Pika 2","prompt adaptation","routing rules"]
---

<p>Different video models excel at different things: some render text accurately, some hold long takes steady, some keep image-to-video consistent. PenShot's model routing node runs after prompt generation and uses <strong>deterministic rules</strong> to pick the target model and generation mode for each fragment, producing an explainable, directly consumable <code>route_plan</code>.</p>

<blockquote>This page corresponds to the v0.4.9 source. Routing only performs model selection and prompt adaptation; it calls no video generation API. Actual rendering is still done downstream.</blockquote>

<h2>Understand it in 30 seconds</h2>
<table>
<thead>
<tr><th style="text-align:left">Question</th><th style="text-align:left">How routing handles it</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">Which model should each fragment use</td><td style="text-align:left">Extract the fragment's text, motion, consistency, style and duration features, then match the highest-priority rule</td></tr>
<tr><td style="text-align:left">Are the rules reproducible</td><td style="text-align:left">Everything is keyword and numeric matching with no LLM call, so the same input yields the same decision</td></tr>
<tr><td style="text-align:left">Why was this model chosen</td><td style="text-align:left">Each decision carries a <code>reason</code> and the capability declaration, which can go straight into logs or a review UI</td></tr>
<tr><td style="text-align:left">What if the model only supports 5 seconds</td><td style="text-align:left">The prompt package duration is clamped to the model ceiling; if the fragment exceeds the ceiling, a model that can cover the duration is selected automatically</td></tr>
<tr><td style="text-align:left">A rule references an unregistered model</td><td style="text-align:left">That rule is skipped and matching continues with the next one; ultimately it falls back to the default model</td></tr>
<tr><td style="text-align:left">Does a routing failure abort the task</td><td style="text-align:left">No. The exception is only logged as a warning, <code>route_plan</code> stays empty, and all other outputs are produced as usual</td></tr>
</tbody>
</table>

<h2>Quick start: reading route_plan</h2>

```python
from penshot.api import create_penshot_agent

result = create_penshot_agent().breakdown_script(script_text)
route_plan = result.data["instructions"]["route_plan"]

for decision in route_plan["decisions"]:
    print(
        decision["fragment_id"],
        decision["target_model"],
        decision["mode"],
        decision["reason"],
    )

for blocked in route_plan["blocked_fragments"]:
    print("需人工处理，禁止渲染:", blocked)
```


<p>What downstream really needs is <code>adapted_packages</code>: one model-specific prompt package per fragment, containing <code>prompt</code>, <code>negative_prompt</code>, <code>duration</code>, <code>camera</code> and <code>model_params</code>, plus <code>image_prompt</code>, <code>motion_prompt</code>, <code>references</code> and <code>asset_ref</code> in image-to-video mode. <code>decisions</code> is mainly for explanation, auditing and monitoring.</p>

<h2>Capability table for the five models</h2>
<p>The capability declarations are the shared basis for both rule matching and prompt adaptation. Scores are relative values from 0 to 1, meant for comparison rather than as public commitments.</p>

<table>
<thead>
<tr><th style="text-align:left">Model</th><th style="text-align:left">Max duration</th><th style="text-align:left">Image-to-video</th><th style="text-align:left">Structured camera</th><th style="text-align:left">Text rendering</th><th style="text-align:left">Character consistency</th><th style="text-align:left">Aesthetic preference</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>runway_gen4</code></td><td style="text-align:left">10s</td><td style="text-align:left">Supported</td><td style="text-align:left">Supported</td><td style="text-align:left">0.5</td><td style="text-align:left">0.8</td><td style="text-align:left">cinematic</td></tr>
<tr><td style="text-align:left"><code>kling_3</code></td><td style="text-align:left">10s</td><td style="text-align:left">Supported</td><td style="text-align:left">Supported</td><td style="text-align:left">0.7</td><td style="text-align:left">0.9</td><td style="text-align:left">realistic</td></tr>
<tr><td style="text-align:left"><code>luma_dream</code></td><td style="text-align:left">5s</td><td style="text-align:left">Supported</td><td style="text-align:left">Supported</td><td style="text-align:left">0.6</td><td style="text-align:left">0.7</td><td style="text-align:left">cinematic</td></tr>
<tr><td style="text-align:left"><code>sora_2</code></td><td style="text-align:left">60s</td><td style="text-align:left">Not supported</td><td style="text-align:left">Not supported</td><td style="text-align:left">0.95</td><td style="text-align:left">0.85</td><td style="text-align:left">realistic</td></tr>
<tr><td style="text-align:left"><code>pika_2</code></td><td style="text-align:left">4s</td><td style="text-align:left">Supported</td><td style="text-align:left">Supported</td><td style="text-align:left">0.4</td><td style="text-align:left">0.6</td><td style="text-align:left">anime</td></tr>
</tbody>
</table>

<h2>How routing features are extracted</h2>
<p>The routing node reads each <code>AIVideoPrompt</code> and the global contract, and produces six deterministic features. No LLM is involved, so the same fragment never routes differently across two runs.</p>

<table>
<thead>
<tr><th style="text-align:left">Feature</th><th style="text-align:left">How it is determined</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>has_critical_text</code></td><td style="text-align:left">The prompt explicitly requires showing readable text. The Chinese vocabulary includes "文字、字迹、字样、写着、地址、手写、字幕、店名、海报、书名、报纸、书信、标题"; English matches whole words <code>text</code>, <code>readable</code>, <code>address</code>, <code>handwriting</code>, <code>subtitle</code>, <code>newspaper</code>, <code>poster</code>, <code>menu</code>, <code>title</code>. Signs, plaques and screens in the scene count only as atmosphere; only an explicit requirement to show the text on them (写着 / 字样 / 店名) is judged as needing text rendering</td></tr>
<tr><td style="text-align:left"><code>motion_complexity</code></td><td style="text-align:left">Hitting keywords such as fighting, chasing, combat, explosion, dancing, running, rolling, spinning or leaping gives <code>high</code>; hitting walking, turning, pushing, picking up or hugging gives <code>medium</code>; anything else is <code>low</code></td></tr>
<tr><td style="text-align:left"><code>character_consistency_need</code></td><td style="text-align:left"><code>high</code> if the protagonist has an appearance anchor registered in the contract; <code>medium</code> if there is a protagonist but no anchor; <code>low</code> if there is no protagonist</td></tr>
<tr><td style="text-align:left"><code>style_bias</code></td><td style="text-align:left">Judged as <code>anime</code>, <code>realistic</code> or <code>cinematic</code> from the prompt style and body keywords, defaulting to <code>cinematic</code></td></tr>
<tr><td style="text-align:left"><code>duration</code></td><td style="text-align:left">Original fragment duration, in seconds</td></tr>
<tr><td style="text-align:left"><code>needs_first_last_frame</code></td><td style="text-align:left">Whether the fragment involves key text or a character appearance anchor. Fragments covered by a scene anchor also enter the two-stage path, but do not set this feature on their own</td></tr>
</tbody>
</table>

<h2>Rule matching and priority</h2>
<p>The default configuration enables routing (<code>routing.enabled: true</code>); rules are sorted by <code>priority</code> in descending order, and equal priorities are sorted by rule name in ascending order. For each fragment, the first rule is taken whose conditions are all satisfied and whose model is registered.</p>

<table>
<thead>
<tr><th style="text-align:left">Priority</th><th style="text-align:left">Rule</th><th style="text-align:left">Condition</th><th style="text-align:left">Target model</th><th style="text-align:left">Mode</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">100</td><td style="text-align:left"><code>critical_text</code></td><td style="text-align:left"><code>has_critical_text = true</code></td><td style="text-align:left"><code>kling_3</code></td><td style="text-align:left">image_to_video</td></tr>
<tr><td style="text-align:left">90</td><td style="text-align:left"><code>high_consistency</code></td><td style="text-align:left"><code>character_consistency_need = high</code></td><td style="text-align:left"><code>kling_3</code></td><td style="text-align:left">image_to_video</td></tr>
<tr><td style="text-align:left">80</td><td style="text-align:left"><code>complex_motion</code></td><td style="text-align:left"><code>motion_complexity = high</code></td><td style="text-align:left"><code>sora_2</code></td><td style="text-align:left">text_to_video</td></tr>
<tr><td style="text-align:left">70</td><td style="text-align:left"><code>anime_style</code></td><td style="text-align:left"><code>style_bias = anime</code></td><td style="text-align:left"><code>kling_3</code></td><td style="text-align:left">text_to_video</td></tr>
<tr><td style="text-align:left">60</td><td style="text-align:left"><code>cinematic_long_take</code></td><td style="text-align:left"><code>style_bias = cinematic</code> and duration of at least 8 seconds</td><td style="text-align:left"><code>runway_gen4</code></td><td style="text-align:left">text_to_video</td></tr>
</tbody>
</table>

<p>Conditions combine with AND: <code>min_duration</code> and <code>max_duration</code> both take part in the check, and empty fields do not constrain. A fragment may satisfy several rules at once; only the highest-priority one is used, and multiple models are never combined.</p>

<h2>Fallback strategy</h2>
<table>
<thead>
<tr><th style="text-align:left">Situation</th><th style="text-align:left">Result</th><th style="text-align:left">decision.reason</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">A rule matches and its model is registered</td><td style="text-align:left">The rule's target model and mode are used</td><td style="text-align:left">The rule name, such as <code>critical_text</code></td></tr>
<tr><td style="text-align:left">No rule matches and the current target model is registered</td><td style="text-align:left">The current model and mode are kept</td><td style="text-align:left"><code>fallback_current_model</code></td></tr>
<tr><td style="text-align:left">No rule matches and the current target model is not registered</td><td style="text-align:left"><code>routing.default_model</code> is used (default <code>kling_3</code>)</td><td style="text-align:left"><code>fallback_default_model</code></td></tr>
<tr><td style="text-align:left">The fragment duration exceeds the target model ceiling</td><td style="text-align:left">Among the models that can cover that duration, the one with the highest character consistency is picked; on a tie, the one with the smaller max duration</td><td style="text-align:left">The original reason + <code>+duration_fallback:模型名</code></td></tr>
</tbody>
</table>

<p>After <code>routing.enabled</code> is turned off, rules are no longer matched, but "unregistered model → default model" and the duration fallback still apply. That way, even if downstream passes a model name PenShot does not recognize, it never produces an unconsumable route.</p>

<h2>route_plan structure</h2>
<table>
<thead>
<tr><th style="text-align:left">Field</th><th style="text-align:left">Description</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>schema_version</code></td><td style="text-align:left">Routing contract version, currently <code>0.4.4</code></td></tr>
<tr><td style="text-align:left"><code>plan_id</code></td><td style="text-align:left">Unique identifier of this routing plan</td></tr>
<tr><td style="text-align:left"><code>source_model</code></td><td style="text-align:left">Original model name declared at the prompt stage, taken from <code>instructions.metadata.video_model</code></td></tr>
<tr><td style="text-align:left"><code>decisions[]</code></td><td style="text-align:left">Routing decision, mode, reason and capability declaration for each fragment</td></tr>
<tr><td style="text-align:left"><code>adapted_packages[]</code></td><td style="text-align:left">Prompt packages re-adapted for the final target model, consumed directly by downstream</td></tr>
<tr><td style="text-align:left"><code>warnings[]</code></td><td style="text-align:left">Gate 1 cross-fragment warnings and asset constraint warnings</td></tr>
<tr><td style="text-align:left"><code>blocked_fragments[]</code></td><td style="text-align:left">Fragments whose status is not <code>ready</code>, barred from the downstream render queue</td></tr>
</tbody>
</table>

<table>
<thead>
<tr><th style="text-align:left">RouteDecision field</th><th style="text-align:left">Description</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>fragment_id</code> / <code>target_model</code></td><td style="text-align:left">The fragment and the finally selected model</td></tr>
<tr><td style="text-align:left"><code>mode</code></td><td style="text-align:left"><code>text_to_video</code> or <code>image_to_video</code></td></tr>
<tr><td style="text-align:left"><code>reason</code></td><td style="text-align:left">Rule name or fallback reason</td></tr>
<tr><td style="text-align:left"><code>asset_ref</code></td><td style="text-align:left">Scene first-frame reference used by image-to-video; empty when there is none</td></tr>
<tr><td style="text-align:left"><code>capability</code></td><td style="text-align:left">Full capability declaration of the target model</td></tr>
<tr><td style="text-align:left"><code>references</code></td><td style="text-align:left">Fragment asset references; <code>first_frame</code> is the first-frame scene asset</td></tr>
<tr><td style="text-align:left"><code>warnings</code> / <code>status</code></td><td style="text-align:left">Fragment-level warnings and executable status</td></tr>
<tr><td style="text-align:left"><code>degraded_assets</code></td><td style="text-align:left">Asset constraints that must degrade to a silhouette or back view</td></tr>
</tbody>
</table>

<h2>One prompt, five adaptation styles</h2>
<p>After routing selects a model, the prompt is rewritten according to that model's conventions. The differences go beyond the model name and include the positive prefix, negative words, camera phrasing and generation parameters.</p>

<table>
<thead>
<tr><th style="text-align:left">Model</th><th style="text-align:left">Positive prompt</th><th style="text-align:left">Negative prompt</th><th style="text-align:left">Camera phrasing</th><th style="text-align:left">Typical parameters</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">Runway Gen-4</td><td style="text-align:left">Prepend <code>cinematic film still, </code> when missing</td><td style="text-align:left">Original negative words + <code>blurry, low quality, jitter</code></td><td style="text-align:left"><code>camera: {shot_type}, {motion}</code></td><td style="text-align:left">16:9, <code>motion_scale 1.0</code></td></tr>
<tr><td style="text-align:left">Kling 3</td><td style="text-align:left">Append <code>main character: X</code> and <code>high detail, cinematic lighting, 8k</code></td><td style="text-align:left"><code>avoid: {负向词}</code>, defaulting to <code>blurry, distorted</code></td><td style="text-align:left"><code>shot: X, movement: Y</code></td><td style="text-align:left"><code>mode std</code>, camera control enabled</td></tr>
<tr><td style="text-align:left">Luma Dream</td><td style="text-align:left">Keep the original text, no prefix added</td><td style="text-align:left">Kept as is, no words added</td><td style="text-align:left"><code>[shot] [motion]</code></td><td style="text-align:left">720p, 16:9, no loop</td></tr>
<tr><td style="text-align:left">Sora 2</td><td style="text-align:left">Prepend <code>A cinematic scene: </code></td><td style="text-align:left">Fixed empty; no negative prompt is used</td><td style="text-align:left"><code>Shot type: X. Camera movement: Y.</code></td><td style="text-align:left">1080p, text rendering enabled</td></tr>
<tr><td style="text-align:left">Pika 2</td><td style="text-align:left">Append <code>anime style, smooth motion, vibrant colors</code></td><td style="text-align:left"><code>negative_prompt: {负向词}</code></td><td style="text-align:left"><code>-camera {motion} {shot_type}</code></td><td style="text-align:left"><code>motion 1</code>, <code>guidance_scale 12</code>, 24fps</td></tr>
</tbody>
</table>

<p>If the prompt stage already produced a structured <code>camera</code> and the target model supports structured camera control, the adapter passes that parameter through directly instead of generating a textual camera description; when unsupported, it degrades to the model's usual textual phrasing. Fragment duration is uniformly clamped to <code>min(片段时长, 模型最大时长)</code>, and Gate 1 writes a warning whenever clamping happens.</p>

<h2>Relationship with image-to-video</h2>
<p>The routing node runs the two-stage decision first, then rule routing. The two paths divide the work as follows:</p>

<table>
<thead>
<tr><th style="text-align:left">Stage</th><th style="text-align:left">Role</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>apply_image_to_video_routing</code></td><td style="text-align:left">Decides whether the fragment is worth two-stage generation, and attaches the first-frame prompt, motion prompt and asset references</td></tr>
<tr><td style="text-align:left"><code>build_route_plan</code></td><td style="text-align:left">Chooses the target model and mode from the features, and rebuilds the prompt package for the final model</td></tr>
</tbody>
</table>

<p>A rule may switch a fragment to <code>text_to_video</code>; in that case the two-stage fields are cleared, so downstream never receives stale asset references. Switching to <code>image_to_video</code> keeps the existing references, first-frame prompt, motion prompt, warnings and status. If a fragment did not go through fragment-level first-frame construction, routing supplies a static first-frame prompt and a motion prompt, so an image-to-video package never lacks a first frame.</p>

<h2>Configuration and extension</h2>
<p>The default rules live in the <code>routing</code> section of <code>src/penshot/config/settings.yaml</code>. Adding a model takes two steps:</p>

<ol>
<li>Register the capability declaration with <code>register_model(ModelCapability(...))</code>;</li>
<li>Reference that model name in a rule, and set the condition, mode and priority.</li>
</ol>


```python
from penshot.neopen.agent.model_adapter import ModelCapability, register_model

register_model(
    ModelCapability(
        model_name="my_video_model",
        max_duration=8.0,
        supports_image_to_video=True,
        supports_camera_control=False,
        text_rendering_score=0.6,
        character_consistency=0.8,
        aesthetic_bias="cinematic",
    )
)
```


<p>The registry is a static in-process table and is not persisted; every process that needs routing must complete the registration. The adapter factory first normalizes the model name (case-insensitive, mapping old names such as <code>runway</code>, <code>kling</code>, <code>sora</code>, <code>pika</code> and <code>luma</code> to canonical names), then looks up the adapter registry. Only the five models above are built in: when a model is registered with capabilities but has no adapter, the factory falls back to the default <code>runway_gen4</code> adapter and the prompt package's <code>target_model</code> also becomes <code>runway_gen4</code>. To make a custom model truly participate in routing, an adapter must be supplied and registered as well.</p>

<h2>Boundaries and troubleshooting</h2>
<table>
<thead>
<tr><th style="text-align:left">Symptom</th><th style="text-align:left">Cause and action</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left"><code>route_plan</code> is empty</td><td style="text-align:left">The routing node exception was swallowed; check the warning logs. A common cause is empty prompt instructions</td></tr>
<tr><td style="text-align:left">All fragments land on <code>kling_3</code></td><td style="text-align:left">No rule matched and the original model is not registered; check the rule conditions and the model registry</td></tr>
<tr><td style="text-align:left">A rule is written but has no effect</td><td style="text-align:left">An unregistered model is skipped; or not all conditions are satisfied; or a higher-priority rule took precedence</td></tr>
<tr><td style="text-align:left">A fragment suddenly becomes shorter</td><td style="text-align:left">The target model's max duration is below the fragment duration, so the prompt package was clamped; check Gate 1's duration warnings</td></tr>
<tr><td style="text-align:left">A fragment is blocked</td><td style="text-align:left">The scene anchor could not be matched uniquely, so <code>status=needs_manual_fix</code> and the fragment enters <code>blocked_fragments</code>; a human must specify the scene</td></tr>
<tr><td style="text-align:left">Keyword routing is inaccurate</td><td style="text-align:left">Feature extraction is vocabulary-based, so synonymous actions or implied text may be missed; state the action and text requirements explicitly in the prompt</td></tr>
</tbody>
</table>

<h2>Verification and source</h2>

```bash
pytest tests/unit/test_route_model.py \
       tests/unit/test_first_frame_and_usage.py -q
```


<table>
<thead>
<tr><th style="text-align:left">Capability</th><th style="text-align:left">Source location</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">Capability declaration table</td><td style="text-align:left"><code>src/penshot/neopen/agent/model_adapter/capability_registry.py</code></td></tr>
<tr><td style="text-align:left">Feature extraction</td><td style="text-align:left"><code>src/penshot/neopen/agent/model_adapter/route_features.py</code></td></tr>
<tr><td style="text-align:left">Rule engine and fallback</td><td style="text-align:left"><code>src/penshot/neopen/agent/model_adapter/model_router.py</code></td></tr>
<tr><td style="text-align:left">The five model adapters</td><td style="text-align:left"><code>src/penshot/neopen/agent/model_adapter/model_adapter.py</code></td></tr>
<tr><td style="text-align:left">Two-stage decision</td><td style="text-align:left"><code>src/penshot/neopen/agent/model_adapter/image_to_video.py</code></td></tr>
<tr><td style="text-align:left">Default rules</td><td style="text-align:left"><code>src/penshot/config/settings.yaml</code></td></tr>
</tbody>
</table>

<p>For how first-frame prompts are built and when a fragment is blocked see <a href="/docs/advanced/first-frame">First Frame and Image-to-Video</a>; for asset references and the backfill manifest see <a href="/docs/advanced/asset-handoff">Asset Plan and Handoff</a>; for node order see <a href="/docs/core-design/nodes">Workflow Nodes</a>.</p>
