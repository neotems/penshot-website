---
title: "Quick Start"
sidebar_label: "Quick Start"
description: "From installing penshot and configuring the LLM and embedding model to running your first screenplay-to-storyboard task and reading the output. Includes synchronous/asynchronous call examples, asset manifest input and common configuration options."
keywords: ["PenShot install","penshot pip","quick start","LLM configuration","embedding model","screenplay storyboard","Python SDK","task submission","asset_manifest"]
---

<p>The following is the minimal path from installation and configuration to running your first storyboard task; the examples use the Python SDK. For REST and MCP calls see <a href="/docs/integrations/integration">Integration Guide</a>, and for container deployment see <a href="/docs/getting-started/docker">Docker Deployment</a>. Current version <strong>v0.4.9</strong>.</p>

<h2>Prerequisites</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Component</th>
<th style="text-align:left">Requirement</th>
<th style="text-align:left">Notes</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Python</td>
<td style="text-align:left">3.10 or later</td>
<td style="text-align:left">Matches <code>requires-python</code> in <code>pyproject.toml</code></td>
</tr>
<tr>
<td style="text-align:left">Redis</td>
<td style="text-align:left">6.0 or later, optional</td>
<td style="text-align:left">Shares short-term memory sessions and multi-process task records</td>
</tr>
<tr>
<td style="text-align:left">Docker</td>
<td style="text-align:left">20.10 or later, optional</td>
<td style="text-align:left">Container deployment; Compose v2 is also required when using Compose</td>
</tr>
<tr>
<td style="text-align:left">Memory</td>
<td style="text-align:left">8 GB or more recommended</td>
<td style="text-align:left">Increase as needed for long screenplays and concurrent tasks</td>
</tr>
<tr>
<td style="text-align:left">Storage</td>
<td style="text-align:left">2 GB or more recommended</td>
<td style="text-align:left">Caches, memory files, asset plans and results written to disk</td>
</tr>
</tbody>
</table>
<p>If Redis is not configured or the connection fails, short-term memory automatically degrades to local files (<code>data/memory/{script_id}/</code>) and tasks are not interrupted; single-process SDK scenarios can skip it, and in multi-instance deployments memory is not visible across instances.</p>

<h2>Installation</h2>

```bash
pip install penshot

# 使用通义千问（DashScope）或本地 Ollama 时，安装可选能力
pip install "penshot[full]"

# 或使用官方镜像
docker pull neotems/penshot
```

<p>Core dependencies include <code>langchain-openai</code>, so the OpenAI-compatible endpoints of OpenAI and DeepSeek work out of the box; Ollama and DashScope live in the <code>[full]</code> / <code>[docker]</code> optional groups. <code>[full]</code> also includes the local reranking dependencies. When the matching vendor SDK is missing, the request fails immediately instead of silently switching models. For image startup arguments, Compose and persistence settings see <a href="/docs/getting-started/docker">Docker Deployment</a>.</p>

<h2>Configuration</h2>
<p>Create a <code>.env</code> in the project root and configure at least the chat model, the embedding model and an optional Redis. The chat side supports four vendor families: OpenAI, Qwen (DashScope), DeepSeek and Ollama; <code>API_KEY</code> accepts a <code>${ENV_VAR}</code> indirection to reference environment variables:</p>

```text
# 对话 / 解析 / 审查
PENSHOT_LLM__DEFAULT__BASE_URL=https://dashscope-intl.aliyuncs.com/api/v1
PENSHOT_LLM__DEFAULT__API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
PENSHOT_LLM__DEFAULT__MODEL_NAME=qwen-plus

# 嵌入模型（记忆与语义检索）
PENSHOT_EMBED__DEFAULT__BASE_URL=https://dashscope-intl.aliyuncs.com/api/v1
PENSHOT_EMBED__DEFAULT__API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
PENSHOT_EMBED__DEFAULT__MODEL_NAME=text-embedding-v4

# 短期记忆（可选）
PENSHOT_REDIS_URL=redis://:123456@localhost:6379/0
```

<table>
<thead>
<tr>
<th style="text-align:left">Key group</th>
<th style="text-align:left">Purpose</th>
<th style="text-align:left">Required</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>PENSHOT_LLM__DEFAULT__*</code></td>
<td style="text-align:left">Chat, screenplay parsing, prompt conversion and audit</td>
<td style="text-align:left">Required</td>
</tr>
<tr>
<td style="text-align:left"><code>PENSHOT_EMBED__DEFAULT__*</code></td>
<td style="text-align:left">Text embedding for memory and semantic retrieval</td>
<td style="text-align:left">Required when using memory or template recall</td>
</tr>
<tr>
<td style="text-align:left"><code>PENSHOT_REDIS_URL</code></td>
<td style="text-align:left">Short-term memory sessions and multi-process task records</td>
<td style="text-align:left">Optional</td>
</tr>
</tbody>
</table>
<p><code>.env</code> does not need to be loaded manually: importing <code>penshot.config</code> searches the current directory, the two parent directories, the user config directory, the package install directory and, in development mode, the project root, in that order. To override existing variables call <code>load_dotenv(override=True)</code>. For the full set of keys see <code>.env.example</code> in the repository, which also covers FALLBACK vendor settings, retrievers and Redis connection pool configuration. When the default model is unavailable, point <code>PENSHOT_LLM__FALLBACK__*</code> at a backup vendor; for a local Ollama simply set <code>BASE_URL</code> to <code>http://localhost:11434/v1</code>.</p>

<h2>Minimal Call</h2>
<p>Prepare a short screenplay organized as “scene → character → action → dialogue”:</p>

```text
script = """
场景：城市街角咖啡店外，雨天，傍晚
角色：林小雨（女，20 岁，学生）
动作：林小雨蹲在长椅旁擦拭被雨淋湿的诗集，神情焦急
台词：林小雨（自语）：明明说好今天还书的……
"""
```

<p>The format is not enforced, but the more complete the following information is, the better the cross-fragment consistency: state the location, time and weather for a scene; state the character, action and emotion for an action; put each line of dialogue on its own line with the speaker labelled; describe prop colors, materials and current state as concretely as possible. Vague descriptions get amplified into differences between fragments at the prompt stage.</p>

<h3>Synchronous Call</h3>

```python
from penshot.api import create_penshot_agent

agent = create_penshot_agent()
result = agent.breakdown_script(script)

if result and result.success:
    instructions = result.data["instructions"]
    fragments = instructions["fragments"]
    print(f"片段数: {len(fragments)}")
    print("路由模型:", instructions.get("metadata", {}).get("video_model"))
```

<p><code>breakdown_script()</code> wraps “submit task + wait for result”; <code>wait_timeout</code> defaults to 300 seconds and the call returns <code>None</code> on timeout, so the caller must check for null. Short screenplays can be waited on synchronously; longer ones are better handled asynchronously.</p>

<h3>Asynchronous Call</h3>

```python
import asyncio

from penshot import ShotLanguage
from penshot.api import PenshotFunction

async def main():
    # 并发与队列上限在构造时确定（默认 max_concurrent=10、queue_size=1000）
    agent = PenshotFunction(language=ShotLanguage.ZH, max_concurrent=5)
    try:
        task_id = agent.breakdown_script_async(
            script,
            callback=lambda r: print(f"完成: {r.task_id}"),
        )
        print(agent.get_task_status(task_id)["status"])

        # 协程，必须在事件循环内 await
        result = await agent.wait_for_result_async(task_id)
        print(result.success, result.status.value)
    finally:
        agent.shutdown()

asyncio.run(main())
```

<ul>
<li><code>breakdown_script_async()</code> is a plain function that returns <code>task_id</code> immediately after submission; do not add <code>await</code>.</li>
<li><code>wait_for_result_async()</code> is a coroutine; in plain scripts use the synchronous <code>wait_for_result(task_id)</code> instead.</li>
<li>You must call <code>shutdown()</code> to release the background event loop and threads, otherwise the process may not exit.</li>
</ul>

<h3>Asset Manifest Binding</h3>
<p>If assets have already been generated externally, pass <code>asset_manifest</code> when submitting the task so fragments can reference first-frame assets directly; the batch methods use the corresponding <code>asset_manifests</code> parameter.</p>

```text
manifest = {
    "schema_version": "0.4.4",
    "bindings": [
        {
            "asset_id": "char_001",
            "view": "front",
            "asset_ref": "https://cdn.example.com/assets/char_001.png",
            "model": "flux-1.1-pro",
            "seed": 42,
        }
    ],
    "asset_id_map": {},
}

task_id = agent.breakdown_script_async(script, asset_manifest=manifest)
```

<p>Assets that are not backfilled or whose backfill fails stay <code>pending</code> and do not block the main flow; the routing node writes fragments that cannot be uniquely matched to a scene anchor into <code>blocked_fragments</code> so downstream can skip rendering them.</p>

<h3>Choosing Between Sync and Async</h3>
<table>
<thead>
<tr>
<th style="text-align:left">Scenario</th>
<th style="text-align:left">Recommendation</th>
<th style="text-align:left">Reason</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Short screenplay, script debugging</td>
<td style="text-align:left">Synchronous</td>
<td style="text-align:left">Simple code, but you must handle the <code>None</code> returned when the 300-second wait times out</td>
</tr>
<tr>
<td style="text-align:left">Long screenplay, web service</td>
<td style="text-align:left">Asynchronous</td>
<td style="text-align:left">Get <code>task_id</code> immediately, poll progress and avoid blocking the request</td>
</tr>
<tr>
<td style="text-align:left">Many concurrent tasks</td>
<td style="text-align:left">Async + task pool</td>
<td style="text-align:left">Control concurrency and queueing with <code>max_concurrent</code> and <code>queue_size</code></td>
</tr>
</tbody>
</table>
<p>The 300 seconds of the synchronous wrapper is only the caller's wait limit; the execution timeout of the async task itself comes from <code>InputState.timeout</code>, 600 seconds by default. <code>ShotConfig.workflow_timeout</code> (1800 seconds by default) is only a fallback when no timeout is passed.</p>

<h3>Task Status and Callbacks</h3>
<ul>
<li><code>get_task_status(task_id)</code> returns a dict with <code>status</code>, <code>stage</code>, <code>current_stage</code>, <code>progress</code> and other fields, usable for polling progress.</li>
<li><code>callback</code> fires when the task completes and receives the result object, usable for notifications or writing to disk.</li>
<li>Once a task reaches a terminal state, call <code>get_task_result(task_id)</code> to fetch the result directly; when the task pool is full new tasks enter the queue, whose limit is <code>queue_size</code>.</li>
</ul>

<h3>Custom Configuration</h3>

```python
from penshot import ShotConfig

config = ShotConfig(
    max_fragment_duration=5.0,
    video_model="runway_gen2",
)
config.llm.temperature = 0.2  # 默认 0.1

agent = create_penshot_agent(config=config)
```

<p>Configuration is injected when the agent is created; <code>breakdown_script()</code> itself does not accept a <code>config</code> argument. LLM sampling parameters live in the nested <code>config.llm</code>, and memory capacity lives in the memory module's <code>MemoryConfig</code>; neither is at the top level of <code>ShotConfig</code>. Asset image generation and model routing are controlled by the <code>image</code> and <code>routing</code> sections of <code>settings.yaml</code>, not by <code>ShotConfig</code>.</p>

<h2>Example Output</h2>
<p>A successful result is a JSON package; an excerpt of its structure follows (the example task has 13 fragments and a total duration of 48.0 seconds):</p>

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
          "negative_prompt": "cartoon, anime, deformed hands, ...",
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
        "decisions": [],
        "blocked_fragments": []
      },
      "global_settings": { "style_consistency": true }
    },
    "asset_plan": { "schema_version": "0.4.4", "assets": [] },
    "asset_manifest": { "schema_version": "0.4.4", "bindings": [] },
    "audit_report": { "status": "passed", "score": 96 },
    "continuity_issues": [],
    "metadata": { "quality_gate": "pass" }
  }
}
```

<ul>
<li><code>prompt</code> is an English description plus a Chinese counterpart, with wording for the same entity reused across fragments; <code>negative_prompt</code> excludes flaws such as cartoons, deformed hands and watermarks.</li>
<li><code>audio_prompt</code> uses <code>voice_type</code> to distinguish narration from character dialogue; ambient sound uses AudioLDM_3 and voice uses XTTSv2; <code>previous_audio_id</code> chains fragments one by one.</li>
<li><code>route_plan</code> records the target model, routing mode, first-frame reference and blocked fragments for each fragment; <code>asset_plan</code> holds declarative image-generation instructions and <code>asset_manifest</code> the binding result after backfill.</li>
<li><code>metadata.quality_gate</code> summarizes the structural check verdict; <code>audit_report</code> gives the score, violations and suggestions.</li>
<li><code>project_info</code> summarizes the fragment count and total duration, useful for estimating downstream generation cost.</li>
</ul>
<p>The sample file on disk names the audio field <code>audio_prompt</code>, while the current <code>AIVideoPrompt</code> model names it <code>audio</code>; follow the model definition when writing parsing code. On failure <code>success</code> is <code>false</code> and the <code>message</code> field gives the reason.</p>

<h2>The Eight Stages</h2>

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
        J[Storyboard sequence + bilingual prompts&lt;br/&gt;+ asset plan + routing results]
    end
    A --&gt; B --&gt; C --&gt; D --&gt; E --&gt; F --&gt; G --&gt; H --&gt; I --&gt; J
    H --&gt;|Issues found| F
    I --&gt;|By origin| D
    I --&gt;|By origin| E
    I --&gt;|By origin| F</div>

<table>
<thead>
<tr>
<th style="text-align:left">Stage</th>
<th style="text-align:left">Node</th>
<th style="text-align:left">Output</th>
<th style="text-align:left">Key point</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Screenplay parsing</td>
<td style="text-align:left"><code>parse_script</code></td>
<td style="text-align:left">Scenes, characters, dialogue, actions, style anchors</td>
<td style="text-align:left">Outputs parsing confidence, completeness and the consistency contract</td>
</tr>
<tr>
<td style="text-align:left">Asset plan</td>
<td style="text-align:left"><code>generate_assets</code></td>
<td style="text-align:left">Specs for character three-view sheets, prop stills and scene anchors</td>
<td style="text-align:left">Declares the plan only by default; <code>asset_manifest</code> can be backfilled</td>
</tr>
<tr>
<td style="text-align:left">Shot segmentation</td>
<td style="text-align:left"><code>segment_shot</code></td>
<td style="text-align:left">Shot sequence with shot sizes and durations</td>
<td style="text-align:left">60 seconds per shot as the default upper limit</td>
</tr>
<tr>
<td style="text-align:left">Fragment splitting</td>
<td style="text-align:left"><code>split_video</code></td>
<td style="text-align:left">Video fragments of about 5 seconds</td>
<td style="text-align:left">Rule and LLM dual path</td>
</tr>
<tr>
<td style="text-align:left">Prompt conversion</td>
<td style="text-align:left"><code>convert_prompt</code></td>
<td style="text-align:left">Bilingual positive prompts, negative prompts, audio prompts</td>
<td style="text-align:left">Calls the LLM per fragment with template recall</td>
</tr>
<tr>
<td style="text-align:left">Model routing</td>
<td style="text-align:left"><code>route_model</code></td>
<td style="text-align:left">Target model, generation mode, first-frame instructions</td>
<td style="text-align:left">5 rules by default, 5 models in the capability registry</td>
</tr>
<tr>
<td style="text-align:left">Quality audit</td>
<td style="text-align:left"><code>audit_quality</code></td>
<td style="text-align:left">Violation entries and repair parameters</td>
<td style="text-align:left">11 rules + LLM review</td>
</tr>
<tr>
<td style="text-align:left">Continuity guardian</td>
<td style="text-align:left"><code>continuity_check</code></td>
<td style="text-align:left">Validation verdict and repair routing</td>
<td style="text-align:left">Six base checks + contract validation, up to 3 repair rounds</td>
</tr>
</tbody>
</table>
<p>The splitting path of <code>split_video</code> depends on shot duration: shots of no more than 5.5 seconds usually become fragments directly without judging semantic boundaries; shots above the threshold with <code>enable_llm=True</code> go to the LLM, which splits at action pauses, sentence ends or emotional turns. With the LLM disabled, above-threshold shots are divided evenly at roughly 2.5 seconds by the rule path; the rule path is deterministic and free of API cost, at the price of cut points possibly landing in the middle of an action.</p>
<p>End-to-end latency depends on the number of LLM calls and model response speed rather than on screenplay length. Prompt conversion and model routing are usually the most time-consuming steps; asset image generation is off by default and adds text-to-image calls when enabled.</p>

<h2>Common Configuration</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Parameter</th>
<th style="text-align:left">Type</th>
<th style="text-align:left">Default</th>
<th style="text-align:left">Description</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left"><code>enable_llm</code></td>
<td style="text-align:left">bool</td>
<td style="text-align:left">True</td>
<td style="text-align:left">Falls back to the rule implementation when disabled</td>
</tr>
<tr>
<td style="text-align:left"><code>duration_split_threshold</code></td>
<td style="text-align:left">float</td>
<td style="text-align:left">5.5</td>
<td style="text-align:left">Duration threshold that triggers splitting and hands the shot to the LLM</td>
</tr>
<tr>
<td style="text-align:left"><code>max_fragment_duration</code></td>
<td style="text-align:left">float</td>
<td style="text-align:left">5.0</td>
<td style="text-align:left">Maximum duration per fragment (seconds)</td>
</tr>
<tr>
<td style="text-align:left"><code>min_fragment_duration</code></td>
<td style="text-align:left">float</td>
<td style="text-align:left">1.0</td>
<td style="text-align:left">Minimum duration per fragment (seconds)</td>
</tr>
<tr>
<td style="text-align:left"><code>max_shot_duration</code></td>
<td style="text-align:left">float</td>
<td style="text-align:left">60.0</td>
<td style="text-align:left">Maximum duration per shot (seconds)</td>
</tr>
<tr>
<td style="text-align:left"><code>ai_splitter_enabled</code></td>
<td style="text-align:left">bool</td>
<td style="text-align:left">True</td>
<td style="text-align:left">Whether LLM-based intelligent splitting is enabled</td>
</tr>
<tr>
<td style="text-align:left"><code>max_prompt_length</code></td>
<td style="text-align:left">int</td>
<td style="text-align:left">200</td>
<td style="text-align:left">Upper bound on prompt length (counted in words)</td>
</tr>
<tr>
<td style="text-align:left"><code>min_prompt_length</code></td>
<td style="text-align:left">int</td>
<td style="text-align:left">20</td>
<td style="text-align:left">Lower bound on prompt length</td>
</tr>
<tr>
<td style="text-align:left"><code>video_model</code></td>
<td style="text-align:left">str</td>
<td style="text-align:left">runway_gen2</td>
<td style="text-align:left">Source video model the prompts target; routing may rewrite the target model by rule</td>
</tr>
<tr>
<td style="text-align:left"><code>audio_model</code></td>
<td style="text-align:left">str</td>
<td style="text-align:left">XTTSv2</td>
<td style="text-align:left">Audio model the prompts target</td>
</tr>
<tr>
<td style="text-align:left"><code>max_total_loops</code></td>
<td style="text-align:left">int</td>
<td style="text-align:left">20</td>
<td style="text-align:left">Base for the global loop budget; the runtime ceiling is 40</td>
</tr>
<tr>
<td style="text-align:left"><code>workflow_timeout</code></td>
<td style="text-align:left">int</td>
<td style="text-align:left">1800</td>
<td style="text-align:left">Fallback timeout (seconds) when no <code>InputState.timeout</code> is passed</td>
</tr>
<tr>
<td style="text-align:left"><code>human_intervention_timeout</code></td>
<td style="text-align:left">int</td>
<td style="text-align:left">300</td>
<td style="text-align:left">Timeout for waiting on human intervention (seconds)</td>
</tr>
</tbody>
</table>
<blockquote>
<p>The <code>llm_model</code>, <code>enable_memory</code> and <code>enable_quality_audit</code> fields from older docs are not part of <code>ShotConfig</code>; the quality audit related fields are kept commented out in the source, so do not write code against the old examples.</p>
</blockquote>

<h2>Quality and Memory</h2>

<div class="mermaid">flowchart TB
    A[Stage artifacts] --&gt; B[11 rule checks]
    B --&gt; C[In-depth LLM review]
    C --&gt; D{Status by severity}
    D --&gt;|PASSED/MINOR| E[Pass through]
    D --&gt;|MODERATE/MAJOR| F[Generate repair parameters&lt;br/&gt;back to conversion node]
    D --&gt;|CRITICAL/FAILED| G[Retry or manual]
    E --&gt; H[Continuity guardian&lt;br/&gt;repair routed by origin]
    H --&gt; I[Final output]</div>

<p>The 11 rule checks of the quality audit cover fragment duration, prompt content and length, fragment count, model support, appearance anchor pollution, contract violations, shot size / camera motion consistency, style and lighting conflicts and asset usage, plus an in-depth LLM review. The status is determined by severity rules: any ERROR gives <code>FAILED</code>, any CRITICAL gives <code>CRITICAL_ISSUES</code>, two MAJOR or one MAJOR plus two MODERATE gives <code>MAJOR_ISSUES</code>, any MODERATE gives <code>MODERATE_ISSUES</code>, any WARNING or a check pass rate below 90% gives <code>MINOR_ISSUES</code>, and a fully clean result gives <code>PASSED</code>. The score starts from the check pass rate and is reduced by severity (INFO 1%, WARNING 5%, MODERATE 15%, MAJOR 30%, CRITICAL 50%, ERROR 100%, capped per category by count). Repair parameters return to the prompt conversion node, and continuity repair targets are decided dynamically by the stage the issue originated in, forming a closed loop; the report also exposes <code>repair_status</code> and <code>post_repair_score</code>, and sets <code>needs_human_review</code> when critical or major issues exceed 2.</p>

<div class="mermaid">flowchart TB
    subgraph Short["Short-term memory (session window)"]
        S1[Message buffer deque&lt;br/&gt;maxlen=20]
        S2[RedisChatMessageHistory&lt;br/&gt;optional persistence]
    end
    subgraph Medium["Medium-term memory (stage summaries)"]
        M1[Stage output summaries&lt;br/&gt;cap 500 tokens]
    end
    subgraph Long["Long-term memory (vector retrieval)"]
        L1[VectorStoreRetrieverMemory]
        L2[top_k=3&lt;br/&gt;score_threshold=0.7]
    end
    Input[Writes from each stage] --&gt; Short
    Short --&gt; Medium
    Medium --&gt; Long
    Long -.-&gt;|Semantic retrieval| Output[Read by later stages]
    Medium -.-&gt;|Stage summaries| Output
    Short -.-&gt;|Immediate context| Output</div>

<p>Default parameters of the three memory layers: the short-term layer keeps 20 messages with a TTL of 3600 seconds; the medium-term summary is capped at 500 tokens and falls back to the summary restored from disk when the session history is empty; long-term retrieval uses <code>k=3</code> with a similarity threshold of 0.7, and the vector store keeps up to 500 records, pruning the oldest once exceeded. All three layers extend <code>BaseMemoryLayer</code>, and key-based read/write with exact hits landed in 0.4.8. Cross-fragment character and prop continuity comes mainly from the consistency contract, asset anchors, the shot timeline and <code>continuity_notes</code>; the memory system is an enhancement rather than the only source.</p>

<h2>Troubleshooting</h2>
<table>
<thead>
<tr>
<th style="text-align:left">Symptom</th>
<th style="text-align:left">Possible cause</th>
<th style="text-align:left">Fix</th>
</tr>
</thead>
<tbody>
<tr>
<td style="text-align:left">Returns <code>None</code> or an empty result</td>
<td style="text-align:left">The synchronous wait exceeded 300 seconds, or no LLM key is configured</td>
<td style="text-align:left">Switch to async with polling; check <code>.env</code> and the screenplay format</td>
</tr>
<tr>
<td style="text-align:left">Missing vendor SDK error</td>
<td style="text-align:left">Optional dependencies not installed</td>
<td style="text-align:left"><code>pip install "penshot[full]"</code></td>
</tr>
<tr>
<td style="text-align:left">Redis connection failure</td>
<td style="text-align:left">Service not running or wrong URL</td>
<td style="text-align:left">Confirm with <code>redis-cli ping</code>; or ignore it, since short-term memory degrades gracefully</td>
</tr>
<tr>
<td style="text-align:left">Fragments clearly exceed the target duration</td>
<td style="text-align:left">Threshold or bounds misconfigured</td>
<td style="text-align:left">Check <code>max_fragment_duration</code> and <code>duration_split_threshold</code></td>
</tr>
<tr>
<td style="text-align:left">Cut points land in the middle of an action</td>
<td style="text-align:left">Rule-based splitting does not judge semantics</td>
<td style="text-align:left">Confirm the shot exceeds 5.5 seconds and <code>enable_llm=True</code></td>
</tr>
<tr>
<td style="text-align:left"><code>route_plan</code> is empty</td>
<td style="text-align:left">Routing failed or the target model is not registered</td>
<td style="text-align:left">Check <code>routing.rules</code> in <code>settings.yaml</code> and the capability registry</td>
</tr>
<tr>
<td style="text-align:left">Some fragments appear in <code>blocked_fragments</code></td>
<td style="text-align:left">The scene anchor cannot be matched uniquely, or the asset needs manual repair</td>
<td style="text-align:left">Fill in <code>asset_manifest</code> or edit the asset prompt manually</td>
</tr>
<tr>
<td style="text-align:left">Prompts get truncated</td>
<td style="text-align:left">The output token limit is too low or the length constraints are too tight</td>
<td style="text-align:left">Adjust <code>config.llm.max_tokens</code> and <code>max_prompt_length</code></td>
</tr>
<tr>
<td style="text-align:left">Process does not exit</td>
<td style="text-align:left">Background event loop and threads are not released</td>
<td style="text-align:left">Call <code>agent.shutdown()</code> in <code>finally</code></td>
</tr>
<tr>
<td style="text-align:left">Tasks not found across processes</td>
<td style="text-align:left">Redis is not configured, so task records live in-process</td>
<td style="text-align:left">Configure <code>PENSHOT_REDIS_URL</code>, or switch to a single process</td>
</tr>
</tbody>
</table>

<h2>Next Steps</h2>
<p>If you need an HTTP service or an MCP entry point, start it directly after installation; you can also run it in a container:</p>

```bash
# REST，默认监听 0.0.0.0:8000
story-shot-agent serve-rest

# MCP stdio 服务
python -m penshot.mcp_server --max-concurrent 5 --queue-size 500

# 官方镜像
docker run -d --name penshot -p 8000:8000 --env-file .env neotems/penshot:latest
```

<ul>
<li><a href="/docs/getting-started/docker">Docker Deployment</a>: image, Compose, Redis, persistence and health checks.</li>
<li><a href="/docs/core-design/architecture">Architecture</a>: the twelve registered nodes, eight-state decision routing and three-level loop protection.</li>
<li><a href="/docs/core-design/nodes">Workflow Nodes</a>: inputs, rules and failure degradation for each node.</li>
<li><a href="/docs/core-design/consistency">Consistency Strategy</a>: contract, asset anchors and the repair loop.</li>
<li><a href="/docs/core-design/checkpoint">Checkpoints and Recovery</a>: current capabilities for state persistence and recovery.</li>
<li><a href="/docs/integrations/integration">Integration Guide</a>: REST, Python SDK and MCP integration.</li>
<li><a href="/docs/integrations/mcp">MCP Server</a>: the seven tools and Claude Desktop configuration.</li>
</ul>
<p>Source code and packages: <a href="https://github.com/neopen/story-shot-agent">GitHub</a>, <a href="https://pypi.org/project/penshot/">PyPI</a>; for product information see <a href="https://pengline.cn">pengline.cn</a>.</p>
