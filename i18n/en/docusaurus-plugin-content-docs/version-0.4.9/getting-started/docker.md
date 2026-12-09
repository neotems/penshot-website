---
title: "Docker Deployment"
sidebar_label: "Docker Deployment"
description: "Deploy the PenShot REST service with the official image or Docker Compose: image entry point, environment variables, Redis, data persistence, health checks and multi-replica limitations."
keywords: ["PenShot Docker","Docker deployment","docker compose","REST service","Redis","container image","health check","data persistence"]
---

<p>PenShot ships an official container image that packages the REST service, the task pool and the workflow into a single process. The image listens on port 8000 by default and includes a health check; add Redis when tasks and short-term memory need to be shared across processes.</p>

<h2>Image and Container</h2>
<table>
<thead>
<tr><th style="text-align:left">Item</th><th style="text-align:left">Description</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">Image</td><td style="text-align:left"><code>neotems/penshot:latest</code> (Docker Hub); <code>ghcr.io/neopen/penshot:latest</code> (GHCR mirror)</td></tr>
<tr><td style="text-align:left">Base image</td><td style="text-align:left"><code>python:3.11-slim</code>, non-root user <code>appuser</code> (uid 1000)</td></tr>
<tr><td style="text-align:left">Port</td><td style="text-align:left"><code>8000</code>; the container always listens on <code>0.0.0.0</code></td></tr>
<tr><td style="text-align:left">Entry point</td><td style="text-align:left"><code>python -m scripts.entrypoint start</code>, which hands off to <code>main.py</code></td></tr>
<tr><td style="text-align:left">Health check</td><td style="text-align:left"><code>curl -f http://localhost:8000/health</code>, every 30 seconds</td></tr>
<tr><td style="text-align:left">Tags</td><td style="text-align:left"><code>latest</code> follows main; official releases use semantic version tags</td></tr>
</tbody>
</table>
<p>Both registries publish the same image. Pin a version tag in production so <code>latest</code> does not drift with main. The container runs only the REST service and contains no reverse proxy, TLS or authentication; put it behind a gateway before exposing it, and MCP protocol clients cannot connect to port 8000 directly.</p>

<h2>Quick Start</h2>
<p>Prepare <code>.env</code> first with at least the chat model, and add the embedding model when you use memory or semantic retrieval:</p>

```ini
PENSHOT_LLM__DEFAULT__BASE_URL=https://api.deepseek.com
PENSHOT_LLM__DEFAULT__API_KEY=sk-xxxxxxxx
PENSHOT_LLM__DEFAULT__MODEL_NAME=deepseek-chat

PENSHOT_EMBED__DEFAULT__BASE_URL=https://dashscope-intl.aliyuncs.com/api/v1
PENSHOT_EMBED__DEFAULT__API_KEY=sk-xxxxxxxx
PENSHOT_EMBED__DEFAULT__MODEL_NAME=text-embedding-v4
```

```bash
docker pull neotems/penshot:latest

docker run -d --name penshot \
  -p 8000:8000 \
  --env-file .env \
  --restart unless-stopped \
  neotems/penshot:latest

curl http://localhost:8000/health
```

<p>A <code>{&quot;status&quot;:&quot;healthy&quot;}</code> response from the health check only means the process is ready; it does not mean the model keys work. With a wrong model configuration the container still starts, and the failure happens during task execution with the error written to the logs. For a first deployment, submit a short screenplay to verify the full path from submission to result.</p>

<h3>Passing Environment Variables Directly</h3>
<p>If you would rather not maintain <code>.env</code>, inject configuration one flag at a time with <code>-e</code> in <code>docker run</code>. PowerShell uses a backtick for line continuation:</p>

```bash
docker run -d `
  --name penshot `
  -p 8000:8000 `
  -e PENSHOT_LLM__DEFAULT__BASE_URL="https://api.deepseek.com" `
  -e PENSHOT_LLM__DEFAULT__API_KEY="sk-xxxxxxxxxxxxxx" `
  -e PENSHOT_LLM__DEFAULT__MODEL_NAME="deepseek-v4-flash" `
  -e PENSHOT_EMBED__DEFAULT__BASE_URL="https://dashscope-intl.aliyuncs.com/api/v1" `
  -e PENSHOT_EMBED__DEFAULT__API_KEY="sk-xxxxxxxxxxxxxx" `
  -e PENSHOT_EMBED__DEFAULT__MODEL_NAME="text-embedding-v4" `
  -e PENSHOT_REDIS_URL="redis://:123456@host.docker.internal:6379/0?protocol=2" `
  neotems/penshot:latest
```

<p>On Linux / macOS replace the trailing backticks with <code>\</code>. <code>PENSHOT_REDIS_URL</code> can be omitted: without an external Redis a single container uses its in-process task pool and memory. With an external Redis, write <code>redis://host:6379/0</code> when there is no password and <code>redis://:PASSWORD@host:6379/0</code> when there is one; never put the password in the username position. <code>host.docker.internal</code> works on Docker Desktop; on Linux add <code>--add-host=host.docker.internal:host-gateway</code> or use the service name inside the container network.</p>
<p>Keys written directly into the command end up in your shell history and can be read with <code>docker inspect</code>; for long-running deployments prefer <code>--env-file</code> or your container platform's secret management.</p>

<h2>Docker Compose</h2>
<p>The Compose file shipped with the repository builds the image from local source and starts a Redis 7 instance:</p>

```bash
git clone https://github.com/neopen/story-shot-agent.git
cd story-shot-agent
cp .env.example .env
# 编辑 .env，填入 LLM 与嵌入模型配置

docker compose up -d --build
docker compose ps
docker compose logs -f story-shot-agent
```

<p>The application waits for Redis to become healthy before starting. The default Redis password is <code>123456</code>; the <code>--requirepass</code> value in <code>docker-compose.yml</code> and the application's <code>PENSHOT_REDIS_PASSWORD</code> must be changed together; data is written to the <code>redis_data</code> volume. The application side is limited to 2 CPU / 2 GB, and logs rotate at 10 MB × 3. Stop it with <code>docker compose down</code>; adding <code>-v</code> also deletes the Redis data.</p>
<p>In Compose, <code>image: penshot:latest</code> together with <code>build: .</code> means a local build that does not pull the official image. To use only the published image, switch to the <code>docker run</code> command above, or remove <code>build</code> and point <code>image</code> at <code>neotems/penshot:latest</code>.</p>

<h2>Deployment Topology</h2>

<div class="mermaid">flowchart LR
    C["Caller / frontend"] --&gt;|"HTTP :8000"| A["penshot container&lt;br/&gt;FastAPI /api/v1"]
    A --&gt; T["TaskFactory task pool"]
    T --&gt; W["Workflow orchestration"]
    W --&gt; L["LLM / Embedding API"]
    A -.-&gt;|"shared tasks and sessions"| R[("Redis 7")]
    A -.-&gt;|"/app/data"| D[("Checkpoints / local memory")]
    M["docker compose"] -.-&gt; A
    M -.-&gt; R</div>

<p>A single container is a single process: the task pool, concurrency counters and <code>split_cache</code> all live inside it. With multiple replicas each replica is independent, so Redis must be shared to share task state and short-term memory. Checkpoints are currently write-only and never read (see <a href="/docs/core-design/checkpoint">Checkpoints and Recovery</a>), so putting the checkpoint directory on shared storage still does not enable resuming across replicas.</p>

<h2>Data and Persistence</h2>
<p>The image working directory is <code>/app</code>. Parsing results, template caches, SQLite checkpoints and local memory are written to <code>/app/data</code> by default; Compose does not mount that directory, so this data is lost when the container is recreated and only the Redis volume survives. Mount the data directory when you need to keep it:</p>

```bash
mkdir -p data

docker run -d --name penshot \
  -p 8000:8000 \
  --env-file .env \
  -v "$PWD/data:/app/data" \
  neotems/penshot:latest
```

<p>The container runs as uid 1000, so on Linux make sure the mounted directory is writable: <code>sudo chown -R 1000:1000 data</code>. Bind mounts on Docker Desktop usually need no extra handling. Redis uses its own <code>redis_data</code> volume; other caches are not persisted and are regenerated after the container is recreated.</p>
<p>The paths above correspond to the default <code>development</code> configuration. The environment config file is selected by the <code>ENVIRONMENT</code> variable (default <code>development</code>, <code>production</code> also available), not by <code>PENSHOT_APP__ENVIRONMENT</code>. After switching to <code>production</code>, input, output, cache and model directories move to <code>/data/script-to-shot</code>, logs go to <code>/var/log/script-to-shot</code> and temporary files go to <code>/tmp/script-to-shot</code>; the embedding index, template cache, memory and checkpoints still use <code>./data/...</code> and therefore land under <code>/app/data</code>. Both kinds of directories must be mounted, otherwise data is lost when the container is recreated.</p>

<h2>Startup and Health Checks</h2>

<div class="mermaid">flowchart TD
    A["docker run / compose up"] --&gt; B["scripts.entrypoint start"]
    B --&gt; C["read PENSHOT_API__HOST / PORT&lt;br/&gt;default 0.0.0.0:8000"]
    C --&gt; D["start FastAPI and the task pool"]
    D --&gt; E{"/health returns 200?"}
    E --&gt;|"yes"| F["container healthy"]
    E --&gt;|"no"| G["check docker logs&lt;br/&gt;.env, port and dependencies"]</div>

```bash
docker ps --filter name=penshot
docker logs -f penshot
docker inspect --format '{{.State.Health.Status}}' penshot
```

<p>Both <code>/health</code> and <code>/api/v1/health</code> work; the container health check uses the former. Health status only covers the process and the HTTP listener; it does not verify that the LLM, embedding model or Redis are available.</p>

<h2>Updates and Scaling</h2>
<p>After updating the image, recreate the container and keep the data volume:</p>

```bash
docker pull neotems/penshot:latest
docker rm -f penshot

docker run -d --name penshot \
  -p 8000:8000 \
  --env-file .env \
  -v "$PWD/data:/app/data" \
  neotems/penshot:latest
```

<p>For Compose, run <code>git pull &amp;&amp; docker compose up -d --build</code>. When scaling out, every replica must connect to the same Redis, otherwise tasks and short-term memory are invisible to each other. Checkpoints only support the <code>memory</code> and <code>sqlite</code> modes and there is no PostgreSQL backend; pointing <code>checkpoint_mode</code> at a shared SQLite path cannot handle concurrent writes and resume from a breakpoint across replicas either, because <code>thread_id</code> is not stable during execution and there is no read entry point. The task queue inside a container is not scheduled across replicas, and a failed task still runs again from the beginning.</p>

<h2>FAQ</h2>
<table>
<thead>
<tr><th style="text-align:left">Symptom</th><th style="text-align:left">Cause and fix</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">Container exits right after start</td><td style="text-align:left">Wrong <code>.env</code> path or missing required variables; check <code>docker logs penshot</code> and verify <code>--env-file</code> and key names</td></tr>
<tr><td style="text-align:left">Status stays unhealthy</td><td style="text-align:left">The application failed to start or port 8000 is taken; check the logs and make sure the in-container port is not overridden</td></tr>
<tr><td style="text-align:left">LLM returns 401 / 403</td><td style="text-align:left"><code>BASE_URL</code>, <code>API_KEY</code> and <code>MODEL_NAME</code> do not belong to the same vendor; check all three together</td></tr>
<tr><td style="text-align:left">Redis connection failure</td><td style="text-align:left">Inside the container <code>localhost</code> points at the container itself; use the service name <code>redis</code> under Compose and <code>host.docker.internal</code> from the host, adding <code>--add-host=host.docker.internal:host-gateway</code> on Linux</td></tr>
<tr><td style="text-align:left">Writes to <code>/app/data</code> fail</td><td style="text-align:left">The mounted directory is not writable by uid 1000; run <code>chown</code> and restart the container</td></tr>
<tr><td style="text-align:left">MCP clients cannot connect</td><td style="text-align:left">Port 8000 serves REST, not an MCP transport; override the entry point to run stdio: <code>docker run --rm -i --env-file .env --entrypoint python neotems/penshot:latest -m penshot.mcp_server</code></td></tr>
</tbody>
</table>

<h2>Deployment Limitations</h2>
<table>
<thead>
<tr><th style="text-align:left">Limitation</th><th style="text-align:left">Description</th></tr>
</thead>
<tbody>
<tr><td style="text-align:left">Single-process task pool</td><td style="text-align:left">Multiple replicas need a shared Redis; checkpoints are write-only and cannot be used to resume, and <code>split_cache</code> is not shared across replicas</td></tr>
<tr><td style="text-align:left">No authentication or TLS</td><td style="text-align:left">Suitable only for internal networks or behind a gateway; do not expose it directly to the public internet</td></tr>
<tr><td style="text-align:left">Data is not persisted by default</td><td style="text-align:left">Mount <code>/app/data</code>, otherwise it is lost when the container is recreated</td></tr>
<tr><td style="text-align:left">Health checks do not validate models</td><td style="text-align:left">A passing <code>/health</code> does not mean the API key or the embedding model works</td></tr>
</tbody>
</table>
<p>The current definitions of the image and Compose file are governed by the repository's <code>Dockerfile</code> and <code>docker-compose.yml</code>; for environment variables and call parameters see <a href="/docs/getting-started/quick-start">Quick Start</a> and <a href="/docs/integrations/integration">Integration Guide</a>.</p>
