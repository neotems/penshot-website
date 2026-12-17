---
title: "插件开发"
sidebar_label: "插件开发"
description: "PenShot 1.0 插件 SPI：清单、能力、权限、FilmPlan 增强、端口提供者与测试工具。"
keywords: ["插件","Plugin SPI","PluginManifest","Capability","FilmPlan 增强","PortProvider","entry point"]
sidebar_position: 3
---

插件是 1.0 的主要扩展方式。目标是：**不修改核心代码，也能提供能力、替换端口、增强 `FilmPlan` 或包装 Stage**。

## 使用场景

- 需要不修改核心代码地提供能力、替换端口、增强 `FilmPlan` 或包装 Stage 时，编写插件。
- 需要在交付前校验或补充契约（例如风格一致性）时，使用 `after` 阶段增强器。
- 需要提供自定义知识、记忆、缓存或模型适配实现时，使用端口提供者。

## 插件能做什么

| 扩展点 | 作用 |
| --- | --- |
| 能力（Capability） | 向宿主提供可协商的命名能力 |
| `FilmPlan` 增强 | 在 `before` / `after` 阶段修改或校验契约 |
| 端口提供者 | 提供 `knowledge`、`memory`、`cache`、`model_adapter` 等实现 |
| Stage 工厂 | 包装或替换内置业务 Stage |
| 生命周期 | `startup` / `shutdown` 建立与释放资源 |

插件不能直接访问工作流、任务管理器或检查点器。运行时服务通过 `PluginServices` 注入。

## 清单

```json
{
  "manifest_version": "1.0",
  "plugin": {
    "plugin_id": "com.example.style-guard",
    "plugin_version": "1.0.0",
    "edition": "third-party",
    "name": "Style Guard",
    "description": "在输出前校验风格一致性",
    "capabilities": [
      {
        "capability_id": "style.guard.enhanced",
        "version": "1.0"
      }
    ]
  },
  "entrypoint": "style_guard.plugin:StyleGuardPlugin",
  "compatibility": {
    "api_version": "~1.0",
    "penshot_version": ">=1.0,<2.0",
    "python_version": ">=3.10"
  },
  "permissions": ["workflow.extend"],
  "dependencies": [],
  "configuration": {
    "strict": true
  },
  "license": "Apache-2.0"
}
```

字段约束：

| 字段 | 约束 |
| --- | --- |
| `plugin.plugin_id` | 小写字母/数字开头，允许 `.`、`_`、`-`，最长 128 |
| `plugin.plugin_version` | 语义化版本 |
| `plugin.edition` | `community` / `professional` / `third-party` |
| `capability_id` | 小写字母开头，至少包含一个点，例如 `style.guard.enhanced` |
| `compatibility.api_version` | 与宿主 SPI 版本兼容，当前 `1.0` |
| `permissions` | 只能使用预定义权限 |

## 权限

| 权限 | 说明 |
| --- | --- |
| `model.invoke` | 调用 LLM |
| `tool.execute` | 执行工具 |
| `filesystem.read` / `filesystem.write` | 读写文件 |
| `network.connect` | 访问网络 |
| `storage.read` / `storage.write` | 读写存储 |
| `memory.read` / `memory.write` | 读写记忆 |
| `event.subscribe` | 订阅事件 |
| `workflow.extend` | 增强工作流与 `FilmPlan` |
| `secret.read` | 读取密钥 |

权限由宿主在构造 `PluginRegistry` 时授权：

```python
registry = PluginRegistry(
    plugins=[StyleGuardPlugin()],
    granted_permissions={"workflow.extend"},
)
```

插件声明了未授权权限时，相关能力或端口调用会抛出 `PluginPermissionError`。

## 实现插件

```python
from penshot.plugins import (
    Capability,
    CapabilityRequest,
    FilmPlanEnhancer,
    Plugin,
    PluginContext,
    PluginManifest,
    PluginServices,
)


class StyleGuardPlugin(Plugin):
    manifest = PluginManifest.model_validate({
        "manifest_version": "1.0",
        "plugin": {
            "plugin_id": "com.example.style-guard",
            "plugin_version": "1.0.0",
            "edition": "third-party",
            "capabilities": [
                {"capability_id": "style.guard.enhanced", "version": "1.0"}
            ],
        },
        "entrypoint": "style_guard.plugin:StyleGuardPlugin",
        "permissions": ["workflow.extend"],
    })

    def configure(self, config):
        self.strict = bool(config.get("strict", True))

    def configure_services(self, services: PluginServices):
        self.memory = services.memory

    def startup(self):
        pass

    def shutdown(self):
        pass

    def capabilities(self):
        return (
            Capability(
                capability_id="style.guard.enhanced",
                capability_version="1.0",
                handler=self._guard,
                permissions=frozenset({"workflow.extend"}),
            ),
        )

    def enhancers(self):
        return (
            FilmPlanEnhancer(
                phase="after",
                handler=self._enhance,
                permissions=frozenset({"workflow.extend"}),
            ),
        )

    def ports(self):
        return ()

    def _guard(self, request: CapabilityRequest, context: PluginContext):
        return {"ok": True, "payload_keys": sorted(request.payload)}

    def _enhance(self, film_plan, context: PluginContext):
        if self.strict and film_plan.continuity.score < 80:
            film_plan.status = "NEEDS_MANUAL"
        return film_plan
```

处理器可以是同步函数，也可以返回可等待对象。

## `FilmPlan` 增强

| 阶段 | 时机 | 典型用途 |
| --- | --- | --- |
| `before` | 计划组装早期、最终校验前 | 补充字段、注入下游适配信息 |
| `after` | 计划组装完成后、交付前 | 记录指标、附加只读注解 |

规则：

- 增强器必须返回 `FilmPlan` 或 `None`；`None` 表示不修改。
- 增强器在深拷贝的候选计划上执行，异常会向上抛出并终止本次增强。
- 增强结果仍会经过契约校验，非法修改会被拒绝。
- 任一步失败都不会保留部分修改；修订号由宿主统一维护。
- 增强器默认需要 `workflow.extend` 权限。

## 端口提供者

```python
from penshot.plugins import PortProvider


def ports(self):
    return (
        PortProvider(
            port_name="knowledge",
            factory=lambda: MyKnowledge(),
            permissions=frozenset({"storage.read"}),
        ),
    )
```

解析规则：

- 端口名必须是已登记的 `PortName`，否则视为未提供。
- 注册期校验端口版本与权限声明。
- 装配期校验宿主授权，再调用 `factory()`。
- 插件端口优先于社区默认实现。

## Stage 工厂

需要包装单个业务阶段时，提供 `stage_factory` 端口：

```python
class MyStageFactory:
    def create(self, stage, default):
        return WrappedStage(stage)
```

要求：

- 返回值非空。
- 覆盖该 Stage 的全部必需方法（见[运行时装配](../core-design/runtime.md)）。
- 抛出异常时会被记录，原始 Stage 继续可用。

## 安装与发现

通过 Python entry point 分发：

```toml
[project.entry-points."penshot.plugins"]
style_guard = "style_guard.plugin:StyleGuardPlugin"
```

宿主发现：

```python
from penshot.plugins import discover_plugins

plugins = discover_plugins()
registry = PluginRegistry(plugins, granted_permissions={"workflow.extend"})
```

无法加载的插件会被跳过并记录告警，不会阻断其他插件。

## 测试

```python
from penshot.plugins import conformance_errors, validate_plugin

errors = conformance_errors(plugin)
assert errors == []
validate_plugin(plugin)          # 失败时抛出 PluginConformanceError
```

建议测试：

- 清单 Schema 与权限。
- 能力 ID 与版本。
- 增强器返回类型与异常行为。
- 端口工厂在未授权时的失败路径。
- 重复注册与注销后的状态清理。

## 兼容与版本

- `PLUGIN_API_VERSION = "1.0"`。
- `SPI_VERSION` 与插件 API 版本独立演进。
- `api_version` 使用 PEP 440 范围表达式，例如 `~1.0`、`>=1.0,<2.0`。
- 宿主为源码树运行时，会跳过 `penshot_version` 校验并告警。

## 限制

| 限制 | 说明 |
| --- | --- |
| 不能读写工作流内部状态 | 只能通过上下文与服务访问 |
| 不能绕过契约校验 | 增强结果仍需通过 Schema 与语义校验 |
| 不能直接启动任务 | 任务治理属于宿主 |
| 不能修改核心字段语义 | 只能补充或调整允许修改的字段 |
| `after` 阶段失败会向上抛出 | 宿主不会保留部分修改 |

## 注意事项与建议

- 权限必须在清单声明并由宿主在构造 `PluginRegistry` 时授予，缺一不可；未授权调用会抛出 `PluginPermissionError`。
- 增强器收到的是深拷贝候选计划，必须返回 `FilmPlan` 或 `None`；异常会终止本次增强且不保留部分修改，修订号由宿主统一维护。
- 增强结果仍会经过契约校验，插件不能绕过 Schema 与语义校验，也不能修改核心字段语义。
- 端口名必须是已登记的 `PortName`，否则视为未提供；`stage_factory` 返回值必须非空且覆盖该 Stage 的全部必需方法。
- 无法加载的插件会被跳过并告警，发现过程不做权限授予；兼容性 `api_version` 使用 PEP 440 范围表达式。
- 插件不能直接访问工作流、任务管理器或检查点器，只能通过 `PluginServices` 注入的服务访问。

## 相关实现

- 公共 SPI：`plugins/api/models.py`
- 注册表：`plugins/registry/registry.py`
- 发现：`discover_plugins`
- 测试工具：`plugins/testing.py`
