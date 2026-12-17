---
title: "公共工具与日志"
sidebar_label: "公共工具与日志"
description: "PenShot 1.0 的 utils 与 logger：环境加载、路径解析、对象转换、文件/哈希、字符串计数、Redis 与日志配置。"
keywords: ["utils","logger","日志","环境变量","路径解析","dotenv","Redis","对象转换","哈希"]
sidebar_position: 11
---

`utils` 与顶层 `logger` 提供跨层复用的基础设施。它们不包含分镜业务规则，也不依赖 `agents`、`engine` 或 `adapters`。

## 使用场景

- 需要统一日志格式、文件输出与级别控制时，使用 `logger`。
- 需要在模块间复用环境加载、路径解析、对象转换、哈希与字符串计数时，使用 `utils`。
- 需要把业务常量、路径与序列化收敛到统一位置，避免散落魔法数字与相对路径。

## 日志

`penshot/logger.py` 提供统一日志入口：

| API | 作用 |
| --- | --- |
| `info` / `warning` / `error` / `critical` / `debug` | 标准级别日志 |
| `exception` | 记录异常堆栈 |
| `log_with_context` | 带上下文字典的结构化日志 |
| `log_function_call` | 记录函数参数与结果 |
| `log_performance` | 记录耗时与性能指标 |
| `get_logging_manager` | 获取日志配置管理器 |

日志行为：

| 配置 | 默认值 | 说明 |
| --- | --- | --- |
| `PENSHOT_LOG_TO_FILE` | `1` | `0/false/no/off` 时只输出控制台 |
| `PENSHOT_LOG_FILE` | 空 | 覆盖日志文件路径，常用于测试重定向 |
| 日志文件 | `logs/` | 按天切分，保留最近若干份 |
| 编码 | `utf-8` | 避免中文乱码 |
| 级别 | `INFO` | 可由 `logging.yaml` 覆盖 |

日志配置来自 `logging.yaml`，支持：

- 根日志与命名 logger 的独立级别。
- 控制台与文件 handler 的不同格式。
- `backupCount`、`maxBytes` 与编码。
- 运行期通过 `setLevel` 调整。

MCP 服务使用 `stderr` 输出日志，避免污染 stdio 协议；REST 与 CLI 使用标准日志配置。

## 环境与 dotenv

### `env_utils`

| 函数 | 作用 |
| --- | --- |
| `ensure_directory(path)` | 创建目录并返回是否成功 |
| `is_path_valid(path)` | 判断路径是否有效 |
| `get_relative_path(...)` | 计算相对路径 |
| `print_large_ascii()` | 启动横幅 |

### `dotenv_loader`

| API | 作用 |
| --- | --- |
| `load_dotenv(override=False)` | 加载 `.env`，返回键值 |
| `get_dotenv_loader()` | 获取单例加载器 |
| `show_dotenv_summary()` | 输出已加载配置摘要 |

约定：

- `.env` 只加载一次，默认不覆盖已存在的环境变量。
- 环境变量优先于 YAML；`PENSHOT_` 前缀与 `__` 分隔嵌套键。
- 密钥值在日志与摘要中会被掩码。
- `${VAR}` 引用是否展开由 [harness](./harness.md) 的受信上下文决定。

## 路径解析

`PathResolver` 负责定位项目根目录与标准目录：

| 方法/属性 | 说明 |
| --- | --- |
| `get_project_root(strategies)` | 按策略查找根目录 |
| `_from_env` | 读取 `PROJECT_ROOT` |
| `_from_marker_files` | 按 `pyproject.toml` 等标记文件向上查找 |
| `_from_caller` | 从调用方文件推断 |
| `_from_cwd` | 回退当前目录 |
| `DATA_DIR` | `<root>/data` |
| `LOGS_DIR` | `<root>/logs` |

`file_utils` 基于它提供：

| 函数 | 作用 |
| --- | --- |
| `get_file_path(package, name)` | 包内文件路径 |
| `get_subdir_path(subdir, name)` | 子目录路径 |
| `get_env_path` / `get_config_path` | 环境与配置路径 |
| `get_logging_path` / `get_settings_path` | 日志与设置路径 |
| `load_from_json` / `save_to_json` | JSON 读写 |

## 对象转换

`obj_utils` 处理 Pydantic、dataclass、Enum 与嵌套结构：

| 函数 | 作用 |
| --- | --- |
| `to_dict` / `obj_to_dict` | 对象转字典 |
| `convert_data_dict` | 递归转换，支持 Enum 按 `value` 或 `name` |
| `obj_to_dict_safe` | 失败时返回可序列化的兜底结构 |
| `dict_to_dataclass` / `dict_to_obj` | 字典转 dataclass / 对象 |
| `batch_dict_to_dataclass` | 批量转换 |
| `JSONObject` | 可链式访问的 JSON 包装 |

这些工具主要用于旧视图兼容、日志序列化与测试夹具，不用于契约组装；契约组装必须走 `workflow_film_plan` 的投影函数。

## 哈希与标识

| 函数 | 作用 |
| --- | --- |
| `text_to_id(text, n)` | 取哈希前缀生成短 ID |
| `text_hash_id` | 稳定文本 ID |
| `text_to_hash_str` / `text_to_256hash_str` | 十六进制摘要 |
| `text_to_hash` / `text_to_256hash` | 字节摘要 |
| `hash_large_text_file` | 流式计算大文件摘要 |

剧本知识库目录名使用 `script_id` 的 SHA-256 前 24 位，避免非法字符与路径穿越。

## 字符串计数

`str_count_utils` 用于时长估算与提示词长度检查：

| 函数 | 说明 |
| --- | --- |
| `count_words_advanced` | 中英文混合计数 |
| `count_words_mixed` | 分别返回中英文与数字计数 |
| `only_count_en` | 只统计英文单词 |
| `final_count_words` | 统一入口 |
| `count_words_nltk` | 可选 NLTK 实现 |

规则实现优先使用确定性计数；NLTK 只在依赖可用时使用。

## 枚举工具

`EnumPrefixMatcher` 支持按前缀匹配枚举值，用于解析用户输入、模型输出与旧版本兼容。匹配失败返回 `None`，由调用方决定回退。

## Redis

`redis_utils` 提供：

| API | 作用 |
| --- | --- |
| `RedisClient` | 连接、健康检查、读写封装 |
| `get_redis_url()` | 从环境变量构造连接地址 |

Redis 只在选择 Redis 任务存储时使用；默认任务存储是 SQLite。连接与降级行为由 NeoTask 的 `TaskPool` 决定。

## 使用约定

| 约定 | 说明 |
| --- | --- |
| 业务常量进 `core/constants` | 不要在工具层新增业务阈值 |
| 日志不打印密钥 | 使用掩码或结构化字段 |
| 路径统一走 `PathResolver` | 避免相对路径依赖 cwd |
| 序列化契约用 Pydantic | 不用 `obj_utils` 替代契约校验 |
| 工具函数保持无状态 | 需要状态时使用显式类或端口 |

## 注意事项与建议

- 工具主要用于旧视图兼容、日志序列化与测试夹具，不用于契约组装；契约组装必须走 `workflow_film_plan` 的投影函数。
- 不要用 `obj_utils` 替代契约校验，序列化契约统一使用 Pydantic。
- `.env` 默认不覆盖已存在的环境变量；`${VAR}` 是否展开由 harness 的受信上下文决定，不要在非受信请求里依赖它。
- 路径统一走 `PathResolver`，避免相对路径依赖 cwd；业务常量进 `core/constants`，不要在工具层新增业务阈值。
- Redis 只在显式选择 Redis 任务存储时使用，默认任务存储是 SQLite；日志与摘要中密钥会被掩码，但仍不要主动打印密钥。

## 相关实现

- 日志：`src/penshot/logger.py`
- 路径：`utils/path_utils.py`、`utils/file_utils.py`
- 环境：`utils/env_utils.py`、`utils/dotenv_loader.py`
- 对象：`utils/obj_utils.py`
- 哈希：`utils/hash_utils.py`
- 字符串：`utils/str_count_utils.py`
- Redis：`utils/redis_utils.py`
