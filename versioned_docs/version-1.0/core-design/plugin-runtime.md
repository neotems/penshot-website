---
title: "插件运行时"
sidebar_label: "插件运行时"
description: "PluginRegistry 的注册、校验、权限、能力调用、FilmPlan 增强、端口解析与生命周期。"
keywords: ["插件运行时","PluginRegistry","注册表","增强器","端口","权限","生命周期","FilmPlan"]
sidebar_position: 9
---

插件开发指南见[插件开发](../integrations/plugins.md)。本页从宿主视角说明插件在运行时如何被注册、校验、调用与关闭。

## 组成

| 模块 | 职责 |
| --- | --- |
| `plugins/api/models.py` | 清单、能力、权限、增强器、端口、上下文等公共模型 |
| `plugins/api/protocols.py` | `Plugin` 协议与宿主服务协议 |
| `plugins/registry/registry.py` | 注册表、校验、调用、增强与端口解析 |
| `plugins/registry/errors.py` | 配置、权限、生命周期、能力、端口错误 |
| `plugins/registry/discovery.py` | entry point 发现 |
| `plugins/testing.py` | 一致性校验与测试辅助 |

`plugins` 只依赖公共 API、`core.contracts` 与端口声明，不 import 工作流、任务或检查点实现。

## 注册流程

<div class="mermaid">flowchart TB
    A[register plugin] --&gt; B[校验对象形状]
    B --&gt; C[清单 JSON Schema]
    C --&gt; D[兼容性校验]
    D --&gt; E{已注册?}
    E --&gt;|是| F[重复注册错误]
    E --&gt;|否| G{启用?}
    G --&gt;|否| H[跳过]
    G --&gt;|是| I[configure]
    I --&gt; J[注入 PluginServices]
    J --&gt; K[收集能力/增强器/端口]
    K --&gt; L{冲突?}
    L --&gt;|是| M[回滚并报错]
    L --&gt;|否| N[写入索引]
    N --&gt; O[startup]
    O --&gt;|失败| P[回滚注册]
    O --&gt;|成功| Q[激活]</div>

### 校验顺序

1. `_validate_plugin_shape`：必须有 `manifest`，且是 `PluginManifest`。
2. JSON Schema：`plugin/plugin-manifest.schema.json`。
3. 兼容性：SPI 版本、Python 版本、Penshot 版本。
4. 授权权限：`granted_permissions` 必须是已知权限。
5. 重复注册：同一 `plugin_id` 只能注册一次。
6. 能力/端口冲突：同一能力或端口只能由一个插件提供。
7. 启动钩子：失败会回滚能力、端口与注册记录。

注册表构造函数会先校验宿主权限集合；未知权限直接抛出 `PluginConfigurationError`。

## 能力

`Plugin.capabilities()` 返回 `Capability`：

| 字段 | 说明 |
| --- | --- |
| `capability_id` | 能力 ID，至少包含一个点 |
| `capability_version` | 能力版本 |
| `handler` | 同步或异步处理函数 |
| `permissions` | 调用所需权限 |

调用：

```python
result = await registry.invoke(
    "style.guard.enhanced",
    payload={"fragment_id": "frag_001"},
    capability_version="1.0",
    task_id="task_abc",
    script_id="script_001",
)
```

行为：

- 能力不存在或版本不匹配抛出 `CapabilityNotFoundError`。
- 权限不足抛出 `PluginPermissionError`。
- 处理器可返回可等待对象，注册表统一 `await`。
- 请求载荷会深拷贝并只读包装，插件不能修改调用方对象。

## `FilmPlan` 增强

增强器按 `phase` 分组：

| 阶段 | 执行时机 |
| --- | --- |
| `before` | 计划组装早期，最终校验前 |
| `after` | 计划组装完成后，交付前 |

执行流程：

1. 收集该阶段全部增强器。
2. 每个增强器收到**深拷贝**的候选计划与插件上下文。
3. 返回 `None` 视为不修改。
4. 对候选计划校验字段、修订号与扩展命名空间。
5. 全部执行完成后，统一把 `revision` 加 1。
6. 在 `extensions["penshot.plugins"]` 记录 `api_version` 与 `applied` 历史。
7. 再次执行完整契约校验。

失败语义：

- 任一增强器抛异常，增强过程终止，部分修改不会保留。
- 修订号只由宿主递增，插件不能自行修改。
- 增强后的计划必须通过契约校验，否则注册表拒绝结果。

## 端口提供者

`Plugin.ports()` 返回 `PortProvider`：

| 字段 | 说明 |
| --- | --- |
| `port_name` | 必须是已登记的 `PortName` |
| `factory` | 返回端口实现的工厂 |
| `permissions` | 使用该端口所需权限 |

解析规则：

- 未登记的端口名视为未提供，返回 `None`。
- 注册期检查端口冲突。
- 解析期检查宿主授权，缺失授权抛出 `PluginPermissionError`。
- 工厂在解析时调用，支持延迟初始化。
- 插件端口优先于社区默认实现。

## 生命周期

| 钩子 | 时机 | 约定 |
| --- | --- | --- |
| `configure(config)` | 注册时 | 读取插件配置 |
| `configure_services(services)` | 注册时 | 获取宿主服务 |
| `startup()` | 激活时 | 建立资源 |
| `shutdown()` | 注销时 | 释放资源 |

`PluginServices` 是宿主提供的只读服务集合，不包含工作流、任务管理器或检查点器。

## 批量注册与关闭

| 方法 | 行为 |
| --- | --- |
| `register_all(plugins)` | 默认隔离单个失败，返回失败列表 |
| `unregister(plugin_id)` | 移除能力/端口，调用 `shutdown`，关闭失败只告警 |
| `close()` | 按注册逆序关闭全部插件 |
| 上下文管理器 | `with PluginRegistry(...)` 自动关闭 |

注册顺序会影响能力/端口冲突的归属；关闭顺序与注册相反。

## 发现

```python
from penshot.plugins import discover_plugins

plugins = discover_plugins()
registry = PluginRegistry(plugins, granted_permissions={"workflow.extend"})
```

- entry point 组为 `penshot.plugins`。
- 单个插件加载失败会跳过并告警，不影响其他插件。
- 发现只负责导入与实例化，不做权限授予。

## 权限模型

| 权限 | 典型用途 |
| --- | --- |
| `model.invoke` | 调用 LLM |
| `tool.execute` | 执行工具 |
| `filesystem.read` / `write` | 读写文件 |
| `network.connect` | 网络访问 |
| `storage.read` / `write` | 存储读写 |
| `memory.read` / `write` | 记忆读写 |
| `event.subscribe` | 事件订阅 |
| `workflow.extend` | 增强工作流与 `FilmPlan` |
| `secret.read` | 读取密钥 |

权限必须在清单声明，并由宿主在构造注册表时授予；声明与授予缺一不可。

## 错误类型

| 错误 | 场景 |
| --- | --- |
| `PluginConfigurationError` | 清单、配置、重复注册、冲突 |
| `PluginPermissionError` | 能力或端口缺少授权 |
| `PluginLifecycleError` | `startup` 失败 |
| `CapabilityNotFoundError` | 能力或版本不存在 |
| `PluginConformanceError` | 测试工具发现契约不一致 |

## 并发与隔离

- 注册表本身不做线程锁；同一 `PluginRegistry` 实例应在单一线程/事件循环内使用。
- 能力处理器可以是异步的，注册表统一等待。
- 增强器按注册顺序串行执行。
- 单个插件失败不会破坏其他插件的注册状态。
- 插件不能直接访问工作流内部状态。

## 相关实现

- 注册表：`plugins/registry/registry.py`
- 公共模型：`plugins/api/models.py`
- 发现：`plugins/registry/discovery.py`
- 测试：`plugins/testing.py`
