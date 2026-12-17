---
title: "插件运行时"
sidebar_label: "插件运行时"
description: "宿主视角下的插件运行时：注册校验、能力调用、FilmPlan 增强、端口解析、生命周期与权限。"
keywords: ["插件运行时","PluginRegistry","注册表","增强器","端口","权限","生命周期"]
sidebar_position: 9
---

本页从宿主视角说明插件如何被注册、校验、调用与关闭；如何写插件见[插件开发](../integrations/plugins.md)。

## 使用场景

- 宿主需要注册、校验并激活插件时，使用 `PluginRegistry` 与清单 Schema 校验。
- 需要调用插件能力或按阶段执行 `FilmPlan` 增强器时，由注册表统一调度与校验。
- 需要解析插件提供的端口时，依赖注册表的端口解析与权限检查。
- 需要发现已安装插件时，使用 `discover_plugins` 读取 `penshot.plugins` entry point。

## 组成

| 模块 | 职责 |
| --- | --- |
| `plugins/api/` | 清单、能力、权限、增强器、端口与宿主服务协议 |
| `plugins/registry/` | 注册表、校验、调用、增强、端口解析与发现 |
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

校验顺序：对象形状 → 清单 Schema → SPI / Python / Penshot 兼容性 → 权限合法性 → 重复注册 → 能力/端口冲突 → 启动钩子。`startup()` 失败会回滚能力、端口与注册记录；注册表构造时若宿主权限集合含未知项，直接抛 `PluginConfigurationError`。

## 能力

`Plugin.capabilities()` 返回 `Capability`：`capability_id`（至少含一个点）、`capability_version`、`handler`、`permissions`。

```python
result = await registry.invoke(
    "style.guard.enhanced",
    payload={"fragment_id": "frag_001"},
    capability_version="1.0",
    task_id="task_abc",
)
```

- 能力或版本不存在抛 `CapabilityNotFoundError`，权限不足抛 `PluginPermissionError`。
- 处理器可为同步或异步，注册表统一 `await`。
- 载荷深拷贝并只读包装，插件不能修改调用方对象。

## `FilmPlan` 增强

| 阶段 | 执行时机 |
| --- | --- |
| `before` | 计划组装早期，最终校验前 |
| `after` | 计划组装完成后，交付前 |

1. 收集该阶段全部增强器，按注册顺序串行执行。
2. 每个增强器收到**深拷贝**的候选计划与插件上下文，返回 `None` 表示不修改。
3. 校验字段、修订号与扩展命名空间。
4. 全部完成后由宿主把 `revision` 加 1，并在 `extensions["penshot.plugins"]` 记录 `api_version` 与 `applied` 历史。
5. 再次执行完整契约校验。

任一增强器抛异常则整体终止，部分修改不保留；修订号只能由宿主递增；增强后的计划必须通过契约校验。

## 端口提供者

`Plugin.ports()` 返回 `PortProvider`：`port_name`（必须是已登记的 `PortName`）、`factory`、`permissions`。

- 未登记的端口名视为未提供，返回 `None`。
- 注册期检查冲突，解析期检查授权，缺失授权抛 `PluginPermissionError`。
- 工厂在解析时调用，支持延迟初始化；插件端口优先于社区默认实现。

## 生命周期与关闭

| 钩子 | 时机 | 约定 |
| --- | --- | --- |
| `configure` / `configure_services` | 注册时 | 读取配置、获取宿主服务 |
| `startup` | 激活时 | 建立资源 |
| `shutdown` | 注销时 | 释放资源，失败只告警 |

`register_all` 默认隔离单个失败并返回失败列表；`unregister` 移除能力与端口后调用 `shutdown`；`close()` 按注册逆序关闭，也可用 `with PluginRegistry(...)`。

## 发现

```python
from penshot.plugins import discover_plugins

plugins = discover_plugins()
registry = PluginRegistry(plugins, granted_permissions={"workflow.extend"})
```

entry point 组为 `penshot.plugins`；单个插件加载失败会跳过并告警，发现过程不做权限授予。

## 权限与错误

| 权限 | 典型用途 |
| --- | --- |
| `model.invoke` / `tool.execute` | 调用 LLM、执行工具 |
| `filesystem.read` / `write` | 读写文件 |
| `network.connect` / `secret.read` | 网络访问、读取密钥 |
| `storage.read` / `write`、`memory.read` / `write` | 存储与记忆读写 |
| `event.subscribe` / `workflow.extend` | 事件订阅、增强工作流与 `FilmPlan` |

权限必须在清单声明并由宿主授予，缺一不可。

| 错误 | 场景 |
| --- | --- |
| `PluginConfigurationError` | 清单、配置、重复注册、冲突 |
| `PluginPermissionError` | 能力或端口缺少授权 |
| `PluginLifecycleError` | `startup` 失败 |
| `CapabilityNotFoundError` | 能力或版本不存在 |
| `PluginConformanceError` | 测试工具发现契约不一致 |

## 并发与隔离

注册表不做线程锁，同一实例应在单一线程或事件循环内使用；增强器串行执行；单个插件失败不影响其他插件；插件不能直接访问工作流内部状态。

## 注意事项与建议

- 注册表不做线程锁，同一实例应在单一线程或事件循环内使用，避免并发注册与调用。
- 增强器收到的是深拷贝候选计划，返回 `None` 表示不改；任一增强器抛异常则整体终止，不留部分修改。
- 修订号只能由宿主递增，插件不要自行改写 `revision`；增强结果必须再次通过契约校验。
- 权限必须「清单声明 + 宿主授权」缺一不可；未知宿主权限会导致构造期 `PluginConfigurationError`。
- `startup()` 失败会回滚注册，`shutdown()` 失败只告警；用 `with PluginRegistry(...)` 或显式 `close()` 释放资源。
