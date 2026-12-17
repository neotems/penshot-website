---
title: "Shared Utilities and Logging"
sidebar_label: "Shared Utilities and Logging"
description: "The PenShot 1.0 utils and logger: environment loading, path resolution, object conversion, file/hashing, string counting, Redis, and logging configuration."
keywords: ["utils","logger","logging","environment variables","path resolution","dotenv","Redis","object conversion","hashing"]
sidebar_position: 11
---

`utils` and the top-level `logger` provide infrastructure reused across layers. They contain no storyboard business rules and do not depend on `agents`, `engine`, or `adapters`.

## Use Cases

- When you need a unified log format, file output, and level control, use `logger`.
- When you need shared environment loading, path resolution, object conversion, hashing, and string counting across modules, use `utils`.
- When you need to centralize business constants, paths, and serialization to avoid scattered magic numbers and relative paths.

## Logging

`penshot/logger.py` provides the unified logging entry point:

| API | Purpose |
| --- | --- |
| `info` / `warning` / `error` / `critical` / `debug` | Standard-level logging |
| `exception` | Records exception stack traces |
| `log_with_context` | Structured logging with a context dictionary |
| `log_function_call` | Records function arguments and results |
| `log_performance` | Records elapsed time and performance metrics |
| `get_logging_manager` | Obtains the logging configuration manager |

Logging behavior:

| Configuration | Default | Description |
| --- | --- | --- |
| `PENSHOT_LOG_TO_FILE` | `1` | When `0/false/no/off`, only the console is used |
| `PENSHOT_LOG_FILE` | Empty | Overrides the log file path; commonly used to redirect output in tests |
| Log files | `logs/` | Rotated daily, retaining the most recent files |
| Encoding | `utf-8` | Prevents garbled Chinese text |
| Level | `INFO` | Can be overridden by `logging.yaml` |

Logging configuration comes from `logging.yaml` and supports:

- Independent levels for the root logger and named loggers.
- Different formats for console and file handlers.
- `backupCount`, `maxBytes`, and encoding.
- Runtime adjustment through `setLevel`.

The MCP service writes logs to `stderr` to avoid polluting the stdio protocol; REST and CLI use the standard logging configuration.

## Environment and dotenv

### `env_utils`

| Function | Purpose |
| --- | --- |
| `ensure_directory(path)` | Creates a directory and returns whether it succeeded |
| `is_path_valid(path)` | Checks whether a path is valid |
| `get_relative_path(...)` | Computes a relative path |
| `print_large_ascii()` | Startup banner |

### `dotenv_loader`

| API | Purpose |
| --- | --- |
| `load_dotenv(override=False)` | Loads `.env` and returns the key-value pairs |
| `get_dotenv_loader()` | Obtains the singleton loader |
| `show_dotenv_summary()` | Outputs a summary of the loaded configuration |

Conventions:

- `.env` is loaded only once and does not override existing environment variables by default.
- Environment variables take precedence over YAML; the `PENSHOT_` prefix and `__` separate nested keys.
- Secret values are masked in logs and summaries.
- Whether `${VAR}` references are expanded is determined by the trusted context described in [harness](./harness.md).

## Path resolution

`PathResolver` is responsible for locating the project root and standard directories:

| Method/property | Description |
| --- | --- |
| `get_project_root(strategies)` | Finds the root directory according to a strategy |
| `_from_env` | Reads `PROJECT_ROOT` |
| `_from_marker_files` | Searches upward for marker files such as `pyproject.toml` |
| `_from_caller` | Infers from the caller's file |
| `_from_cwd` | Falls back to the current directory |
| `DATA_DIR` | `<root>/data` |
| `LOGS_DIR` | `<root>/logs` |

`file_utils` builds on it to provide:

| Function | Purpose |
| --- | --- |
| `get_file_path(package, name)` | Path of a file inside a package |
| `get_subdir_path(subdir, name)` | Path of a subdirectory |
| `get_env_path` / `get_config_path` | Environment and configuration paths |
| `get_logging_path` / `get_settings_path` | Logging and settings paths |
| `load_from_json` / `save_to_json` | JSON reads and writes |

## Object conversion

`obj_utils` handles Pydantic, dataclasses, Enums, and nested structures:

| Function | Purpose |
| --- | --- |
| `to_dict` / `obj_to_dict` | Converts an object to a dictionary |
| `convert_data_dict` | Recursive conversion, supporting Enums by `value` or `name` |
| `obj_to_dict_safe` | Returns a serializable fallback structure on failure |
| `dict_to_dataclass` / `dict_to_obj` | Converts a dictionary to a dataclass / object |
| `batch_dict_to_dataclass` | Batch conversion |
| `JSONObject` | A chainable JSON wrapper |

These utilities are mainly used for legacy view compatibility, log serialization, and test fixtures, not for contract assembly; contract assembly must go through the projection functions of `workflow_film_plan`.

## Hashing and identifiers

| Function | Purpose |
| --- | --- |
| `text_to_id(text, n)` | Takes a hash prefix to generate a short ID |
| `text_hash_id` | Stable text ID |
| `text_to_hash_str` / `text_to_256hash_str` | Hexadecimal digest |
| `text_to_hash` / `text_to_256hash` | Byte digest |
| `hash_large_text_file` | Streams a digest for large files |

The script knowledge base directory name uses the first 24 characters of the `script_id` SHA-256 to avoid illegal characters and path traversal.

## String counting

`str_count_utils` is used for duration estimation and prompt length checks:

| Function | Description |
| --- | --- |
| `count_words_advanced` | Mixed Chinese and English counting |
| `count_words_mixed` | Returns Chinese, English, and numeric counts separately |
| `only_count_en` | Counts English words only |
| `final_count_words` | Unified entry point |
| `count_words_nltk` | Optional NLTK implementation |

Rule implementations prefer deterministic counting; NLTK is used only when the dependency is available.

## Enum utilities

`EnumPrefixMatcher` supports matching enum values by prefix, used to parse user input, model output, and legacy version compatibility. A failed match returns `None`, and the caller decides the fallback.

## Redis

`redis_utils` provides:

| API | Purpose |
| --- | --- |
| `RedisClient` | Connection, health checks, and read/write wrappers |
| `get_redis_url()` | Builds a connection address from environment variables |

Redis is used only when Redis task storage is selected; the default task storage is SQLite. Connection and fallback behavior are determined by the NeoTask `TaskPool`.

## Usage conventions

| Convention | Description |
| --- | --- |
| Business constants go into `core/constants` | Do not add business thresholds in the utility layer |
| Logs must not print secrets | Use masking or structured fields |
| Paths always go through `PathResolver` | Avoid relative paths that depend on the cwd |
| Use Pydantic for serialization contracts | Do not use `obj_utils` as a substitute for contract validation |
| Utility functions remain stateless | Use an explicit class or port when state is required |

## Notes and Recommendations

- The utilities are mainly for legacy view compatibility, log serialization, and test fixtures, not contract assembly; contract assembly must go through the projection functions in `workflow_film_plan`.
- Do not use `obj_utils` as a substitute for contract validation; serialize contracts with Pydantic.
- `.env` does not override existing environment variables by default; whether `${VAR}` is expanded depends on the harness trusted context, so do not rely on it in untrusted requests.
- Always resolve paths through `PathResolver` to avoid relative paths depending on cwd; put business constants in `core/constants` rather than adding business thresholds in the utilities layer.
- Redis is used only when Redis task storage is explicitly selected; the default task storage is SQLite. Secrets are masked in logs and summaries, but still never log them intentionally.

## Related implementation

- Logging: `src/penshot/logger.py`
- Paths: `utils/path_utils.py`, `utils/file_utils.py`
- Environment: `utils/env_utils.py`, `utils/dotenv_loader.py`
- Objects: `utils/obj_utils.py`
- Hashing: `utils/hash_utils.py`
- Strings: `utils/str_count_utils.py`
- Redis: `utils/redis_utils.py`
