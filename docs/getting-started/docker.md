---
title: "Docker 部署"
sidebar_label: "Docker 部署"
description: "使用镜像或 Compose 部署 PenShot 1.0 REST 服务，配置 LLM、健康检查、持久化与 Redis。"
keywords: ["Docker","docker compose","PenShot 部署","REST","Redis","健康检查"]
sidebar_position: 3
---

官方镜像以 `penshot serve-rest` 作为入口，内置 `full` 依赖组，默认监听 `0.0.0.0:8000`，以非 root 用户 `appuser` 运行。

## 使用场景

- 需要快速以容器方式启动 REST 服务，并希望带健康检查与资源限制时，使用 Compose。
- 需要保留任务数据库、检查点与输出时，挂载数据卷或使用 `--env-file`。
- 需要把任务存储切到 Redis 时，启用 `task-redis` profile 并在应用侧显式配置。
- 需要在网关层终止 TLS 并保护 `/api/v1` 时，参考反向代理与安全建议。

## 使用 Compose

```bash
wget https://raw.githubusercontent.com/neopen/story-shot-agent/main/docker-compose.yml
wget https://raw.githubusercontent.com/neopen/story-shot-agent/main/.env -O .env
```

编辑 `.env`，至少填写：

```properties
PENSHOT_LLM__DEFAULT__BASE_URL=https://api.deepseek.com
PENSHOT_LLM__DEFAULT__API_KEY=sk-xxxxxxxx
PENSHOT_LLM__DEFAULT__MODEL_NAME=deepseek-chat
```

启动：

```bash
docker compose up -d
docker compose logs -f story-shot-agent
```

服务地址：

| 用途 | 地址 |
| --- | --- |
| REST API | `http://localhost:8000/api/v1` |
| Swagger | `http://localhost:8000/docs` |
| 健康检查 | `http://localhost:8000/health` |

## 直接使用 docker run

```bash
docker run -d \
  --name penshot \
  -p 8000:8000 \
  -e PENSHOT_LLM__DEFAULT__BASE_URL="https://api.deepseek.com" \
  -e PENSHOT_LLM__DEFAULT__API_KEY="sk-xxxxxxxx" \
  -e PENSHOT_LLM__DEFAULT__MODEL_NAME="deepseek-chat" \
  neotems/penshot:latest
```

如需保留任务数据库、检查点与输出：

```bash
docker run -d \
  --name penshot \
  -p 8000:8000 \
  -v "$(pwd)/data:/app/data" \
  --env-file .env \
  neotems/penshot:latest
```

## 关键环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PENSHOT_API__HOST` | `0.0.0.0`（镜像内） | 监听地址 |
| `PENSHOT_API__PORT` | `8000` | 监听端口 |
| `PENSHOT_LLM__DEFAULT__BASE_URL` | `https://api.openai.com/v1` | LLM 接口地址 |
| `PENSHOT_LLM__DEFAULT__API_KEY` | 空 | API 密钥 |
| `PENSHOT_LLM__DEFAULT__MODEL_NAME` | `gpt-4o` | 模型名 |
| `PENSHOT_LLM__DEFAULT__TIMEOUT` | `300` | 请求超时（秒） |
| `PENSHOT_LLM__DEFAULT__MAX_RETRIES` | `2` | 最大重试次数 |

完整配置以 `settings.yaml` 与 `config_models.py` 为准；环境变量始终优先于 YAML。

## 健康检查与资源

Compose 内置健康检查：

```yaml
healthcheck:
  test: ["CMD-SHELL", "curl -f http://localhost:8000/health || exit 1"]
  interval: 30s
  timeout: 5s
  retries: 3
  start_period: 10s
```

默认资源限制为 `2 CPU / 2 GB`。分镜规划本身是 I/O 密集型，主要开销来自 LLM 调用；并发能力由任务运行时的 `max_concurrent` 控制。

## 可选 Redis

Compose 提供 `task-redis` profile：

```bash
docker compose --profile task-redis up -d
```

该 profile 启动 `redis:7-alpine`，通过 `REDIS_PASSWORD` 设置密码（默认 `penshot-redis`），并开启 AOF 持久化。

:::warning

Redis 容器只是依赖服务。PenShot 默认任务存储是 SQLite（`data/neotask.db`）；要让任务使用 Redis，需要在应用组合根构造任务运行时时显式传入 `storage_type="redis"` 与 `redis_url`。仅启动 Redis 容器不会自动切换存储。

:::

## 反向代理与安全

- 建议在网关层终止 TLS，并将 `/api/v1` 暴露给受信调用方。
- `callback_url` 在 REST 层经过 SSRF 校验，仅允许安全的 HTTP(S) 目标。
- 请求中的 `ShotConfig` 会被清洗，避免外部调用方修改敏感配置。
- 生产环境不要使用默认 Redis 密码，也不要将 `.env` 提交到版本库。

## 构建自定义镜像

```bash
docker build -t penshot:1.0.0 .
```

镜像分为 builder 与 runner 两阶段：builder 预编译 `full` 依赖，runner 仅安装 wheel 并以非 root 用户运行。

## 注意事项与建议

- 镜像内置 `full` 依赖组并以非 root 用户 `appuser` 运行；默认任务存储仍是 SQLite，仅启动 Redis 容器不会切换存储。
- 要让任务使用 Redis，除启用 `task-redis` profile 外，还需在应用组合根显式传入 `storage_type="redis"` 与 `redis_url`。
- 不挂载数据卷时，容器重建会丢失任务数据库、检查点与输出；需要保留时挂载 `/app/data` 或使用 `--env-file`。
- 生产环境不要使用默认 Redis 密码（`penshot-redis`），也不要把 `.env` 提交到版本库。
- 建议在网关层终止 TLS，仅向受信调用方暴露 `/api/v1`；`callback_url` 会经过 SSRF 校验。
