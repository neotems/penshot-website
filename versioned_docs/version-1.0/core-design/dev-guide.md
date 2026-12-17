---
title: "开发者指南"
sidebar_label: "开发者指南"
description: "PenShot 1.0 的本地开发、测试分层、契约同步、扩展流程与提交规范。"
keywords: ["开发指南","本地开发","pytest","ruff","mypy","契约同步","贡献"]
sidebar_position: 7
---

本页面向需要修改 PenShot 源码或新增扩展的开发者。

## 使用场景

- 需要在本地搭建开发环境并运行测试与质量检查时，按本页命令执行。
- 需要修改契约、新增业务 Stage、端口或插件时，遵循对应的变更流程。
- 需要遵守提交规范与文档同步要求，保证变更可审计。

## 本地环境

```bash
git clone https://github.com/neopen/story-shot-agent.git
cd story-shot-agent
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
```

需要重新生成契约绑定时再安装：

```bash
pip install -e ".[dev,codegen]"
```

:::note

`codegen` 依赖 `datamodel-code-generator`，要求 Python `>=3.11`；运行时代码仍支持 Python `>=3.10`。

:::

## 目录约定

```text
src/penshot/
├── core/               领域与契约，不依赖外部框架
│   ├── contracts/      共享契约快照与生成绑定
│   ├── domain/         策略、阶段、任务状态、工作流词表
│   ├── validation/     Schema 与生产语义校验
│   └── constants/      稳定常量
├── engine/
│   ├── ports/          稳定端口与协议
│   └── community/      社区实现与装配
├── agents/             业务智能体
├── providers/          LLM、模型路由、缓存、资产、检索
├── harness/            上下文、人工决策、安全
├── adapters/           SDK、CLI、REST、MCP、NeoTask
└── plugins/            插件 SPI 与注册表
```

依赖方向见[整体架构](./architecture.md)。

## 测试分层

| 目录 | 关注点 |
| --- | --- |
| `tests/unit` | 纯函数、模型、校验、契约快照与工具 |
| `tests/architecture` | 依赖方向、模块边界、禁止反向依赖 |
| `tests/community` | 社区运行时、端口默认实现 |
| `tests/planner` | 规划策略与窗口行为 |
| `tests/workflow` | 节点、决策、检查点、人工介入 |
| `tests/api` | REST 路由、请求校验、审批接口 |
| `tests/task` | 任务队列、批次、恢复 |
| `tests/spi` | 插件清单、权限、端口、增强器 |

常用命令：

```bash
pytest                          # 全量
pytest tests/workflow -q        # 单个目录
pytest -k "checkpoint" -q       # 按关键字
pytest --cov=penshot            # 覆盖率
```

当前覆盖率基线约 69%，门禁为 65%。

## 代码质量

```bash
python -m ruff check .
python -m ruff format --check .
python -m mypy src
```

项目约定：

- 行宽 88，`ruff format` 为准。
- 业务代码允许 `except Exception` 做容错，相关规则已在 `pyproject.toml` 中忽略。
- 接入层与工作流层的宽异常捕获是有意设计，不要为了“整洁”移除。
- 新增公共函数必须有类型标注；内部实现保持简洁。

## 修改契约

契约变更必须按顺序执行：

1. 修改 `core/contracts/shared/snapshots/` 下的快照。
2. 运行生成工具：

```bash
python tools/sync_contracts.py
```

3. 检查生成的 `core/contracts/shared/generated.py`。
4. 补充或更新 `tests/unit` 中的契约测试。
5. 更新文档中的字段说明与示例。

:::warning

不要手改生成文件。生成文件与快照不一致时，契约测试会失败。

:::

## 新增业务 Stage

1. 在 `agents/` 下实现类，满足 `STAGE_SPECS` 中声明的方法。
2. 在 `CommunityEngine` 中增加构造方法。
3. 如需插件替换，确保通过 `stage_factory` 包装，而不是直接修改调用方。
4. 增加单元测试与最小契约测试。
5. 更新[工作流节点](../core-design/nodes.md)文档。

## 新增端口

1. 在 `engine/ports/` 定义 `Protocol` 与默认实现。
2. 在 `PortName` 中登记端口名。
3. 在 `CommunityRuntime` 中按“显式 > 插件 > 默认”解析。
4. 为默认实现补测试，确保无外部依赖也能运行。
5. 更新[运行时装配](../core-design/runtime.md)文档。

## 新增插件

优先通过插件完成，而不是修改核心：

- 声明清单、能力与权限。
- 通过 `capabilities()` 提供能力，通过 `enhancers()` 增强 `FilmPlan`，通过 `ports()` 提供端口。
- 使用 entry point `penshot.plugins` 分发。

详见[插件开发](../integrations/plugins.md)。

## 调试建议

| 问题 | 排查方式 |
| --- | --- |
| 工作流卡住 | 查看 `human_intervention` 日志与审批接口 |
| 反复重试 | 查看节点循环计数与阶段重试计数 |
| 契约校验失败 | 用 `validate_film_plan` 打印全部错误路径 |
| 输出缺少字段 | 检查 `extra=forbid` 与生成绑定是否同步 |
| REST 启动失败 | 确认安装了 `penshot[rest]` 与 NeoTask |
| 任务无法恢复 | 检查 SQLite 路径、权限与任务 TTL |

日志中常见字段：

- `task_id` / `script_id`
- `node_name` / `decision`
- `retry_count` / `max_retries`
- `workflow_start` / `workflow_end`

## 文档与提交

- 文档位于官网仓库 `penshot-website`，版本快照为 `versioned_docs/version-1.0`。
- 官网使用 CommonMark，Mermaid 图必须写成 `<div class="mermaid">…</div>` 原始 HTML；`mermaid` 代码围栏会被当作普通代码块。
- 按功能分次提交，提交信息使用 Conventional Commits。
- 契约、行为或接口变更必须同步更新文档与更新日志。
- 提交前至少运行 `ruff check`、`ruff format --check` 与相关测试。

## 注意事项与建议

- `codegen` 依赖 `datamodel-code-generator`，要求 Python `>=3.11`；运行时代码仍支持 `>=3.10`，按需安装对应 extra。
- 修改契约必须按「快照 → `tools/sync_contracts.py` → 生成绑定 → 契约测试 → 文档」执行，不要手改生成文件。
- 接入层与工作流层的宽异常捕获是有意设计，不要为了“整洁”移除；业务代码允许 `except Exception` 做容错。
- 提交前至少运行 `ruff check`、`ruff format --check` 与相关测试，覆盖率门禁为 65%。
- 文档中的 Mermaid 图必须写成 `<div class="mermaid">…</div>` 原始 HTML；契约、行为或接口变更需同步文档与更新日志。

## 相关文档

- [整体架构](./architecture.md)
- [共享契约](./contracts.md)
- [工作流节点](./nodes.md)
- [插件开发](../integrations/plugins.md)
