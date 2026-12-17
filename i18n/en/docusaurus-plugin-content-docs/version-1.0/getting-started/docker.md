---
title: "Docker Deployment"
sidebar_label: "Docker Deployment"
description: "Deploy the PenShot 1.0 REST service with an image or Compose, and configure the LLM, health checks, persistence, and Redis."
keywords: ["Docker","docker compose","PenShot deployment","REST","Redis","health check"]
sidebar_position: 3
---

The official image uses `penshot serve-rest` as its entry point, bundles the `full` dependency group, listens on `0.0.0.0:8000` by default, and runs as the non-root user `appuser`.

## Use Cases

- When you want to run the REST service in containers quickly with health checks and resource limits, use Compose.
- When you need to keep the task database, checkpoints, and outputs, mount a volume or use `--env-file`.
- When you need Redis task storage, enable the `task-redis` profile and configure it explicitly on the application side.
- When terminating TLS at the gateway and protecting `/api/v1`, follow the reverse-proxy and security guidance.

## Using Compose

```bash
wget https://raw.githubusercontent.com/neopen/story-shot-agent/main/docker-compose.yml
wget https://raw.githubusercontent.com/neopen/story-shot-agent/main/.env -O .env
```

Edit `.env` and fill in at least:

```properties
PENSHOT_LLM__DEFAULT__BASE_URL=https://api.deepseek.com
PENSHOT_LLM__DEFAULT__API_KEY=sk-xxxxxxxx
PENSHOT_LLM__DEFAULT__MODEL_NAME=deepseek-chat
```

Start it:

```bash
docker compose up -d
docker compose logs -f story-shot-agent
```

Service addresses:

| Purpose | Address |
| --- | --- |
| REST API | `http://localhost:8000/api/v1` |
| Swagger | `http://localhost:8000/docs` |
| Health check | `http://localhost:8000/health` |

## Using docker run directly

```bash
docker run -d \
  --name penshot \
  -p 8000:8000 \
  -e PENSHOT_LLM__DEFAULT__BASE_URL="https://api.deepseek.com" \
  -e PENSHOT_LLM__DEFAULT__API_KEY="sk-xxxxxxxx" \
  -e PENSHOT_LLM__DEFAULT__MODEL_NAME="deepseek-chat" \
  neotems/penshot:latest
```

To retain the task database, checkpoints, and outputs:

```bash
docker run -d \
  --name penshot \
  -p 8000:8000 \
  -v "$(pwd)/data:/app/data" \
  --env-file .env \
  neotems/penshot:latest
```

## Key environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `PENSHOT_API__HOST` | `0.0.0.0` (inside the image) | Listen address |
| `PENSHOT_API__PORT` | `8000` | Listen port |
| `PENSHOT_LLM__DEFAULT__BASE_URL` | `https://api.openai.com/v1` | LLM endpoint URL |
| `PENSHOT_LLM__DEFAULT__API_KEY` | Empty | API key |
| `PENSHOT_LLM__DEFAULT__MODEL_NAME` | `gpt-4o` | Model name |
| `PENSHOT_LLM__DEFAULT__TIMEOUT` | `300` | Request timeout (seconds) |
| `PENSHOT_LLM__DEFAULT__MAX_RETRIES` | `2` | Maximum retry count |

The complete configuration is defined by `settings.yaml` and `config_models.py`; environment variables always take precedence over YAML.

## Health checks and resources

Compose includes a built-in health check:

```yaml
healthcheck:
  test: ["CMD-SHELL", "curl -f http://localhost:8000/health || exit 1"]
  interval: 30s
  timeout: 5s
  retries: 3
  start_period: 10s
```

The default resource limit is `2 CPU / 2 GB`. Storyboard planning itself is I/O-intensive, and the main cost comes from LLM calls; concurrency is controlled by `max_concurrent` on the task runtime.

## Optional Redis

Compose provides a `task-redis` profile:

```bash
docker compose --profile task-redis up -d
```

This profile starts `redis:7-alpine`, sets the password via `REDIS_PASSWORD` (default `penshot-redis`), and enables AOF persistence.

:::warning

The Redis container is only a dependency service. PenShot's default task storage is SQLite (`data/neotask.db`); to make tasks use Redis, you must explicitly pass `storage_type="redis"` and `redis_url` when constructing the task runtime at the application composition root. Starting the Redis container alone does not switch the storage automatically.

:::

## Reverse proxy and security

- We recommend terminating TLS at the gateway layer and exposing `/api/v1` only to trusted callers.
- `callback_url` goes through SSRF validation at the REST layer; only safe HTTP(S) targets are allowed.
- The `ShotConfig` in requests is sanitized to prevent external callers from modifying sensitive configuration.
- Do not use the default Redis password in production, and do not commit `.env` to the version repository.

## Building a custom image

```bash
docker build -t penshot:1.0.0 .
```

The image has two stages, builder and runner: the builder pre-compiles the `full` dependencies, and the runner only installs the wheel and runs as a non-root user.

## Notes and Recommendations

- The image bundles the `full` dependency group and runs as the non-root user `appuser`; default task storage is still SQLite, and merely starting a Redis container does not switch storage.
- To make tasks use Redis, besides enabling the `task-redis` profile, explicitly pass `storage_type="redis"` and `redis_url` in the application composition root.
- Without a mounted volume, container recreation loses the task database, checkpoints, and outputs; mount `/app/data` or use `--env-file` when you need to keep them.
- Do not use the default Redis password (`penshot-redis`) in production, and never commit `.env` to version control.
- Terminate TLS at the gateway and expose `/api/v1` only to trusted callers; `callback_url` goes through SSRF validation.
