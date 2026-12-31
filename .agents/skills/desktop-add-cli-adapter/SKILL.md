---
name: desktop-add-cli-adapter
description: 创建或维护可非交互调用的 Rust CLI，明确参数、结构化输出、退出码和真实二进制测试，按需提取共享领域库。
---

# 接入 Rust CLI

先读 [CLI 行为契约](references/cli-contract.md)。以项目已确认的 CLI 范围、命令和公开参数为准。新项目默认采用单 Crate 扁平结构，不强制预先拆分 `_core`；仅当业务需要 Rust 实现且会被其他程序或入口复用时再提取共享领域库到 `framework/`，既有项目沿用当前工作区结构及二进制名称。

1. 将每条命令对应到一个明确的领域用例和至少一条集成回归。CLI 负责参数形状、标准流和退出码；仅当需要跨程序共享时再把值域、权限和状态规则抽到共享库，单入口项目可直接放在成员内清晰模块中。
2. 中性初始化默认生成单 Crate 扁平结构（见 [CLI 模板](assets/example_tool_cli/)）。按项目 ID 改名、登记工作区成员和接口。手工采用模板时，将 `bifang_template_cli_package` 和 `bifang_template_cli_binary` 替换为真实包名与二进制名。原有工具链和依赖先按 `rust.dependency-review` 复核。异步入口保持 current-thread，网络、进程和 I/O 在异步边界处理。
3. 实现可稳定解析的 `--json`、独立标准错误和有意义的退出码。`--help` 可以离线调用，`--version` 从权威版本拼接一次 `v`，常规操作允许非交互调用。
4. 检查真实二进制的成功与失败 JSON、标准流、稳定退出码、`--help` 和 `--version`。新项目的中性命令只返回脚手架状态。

在 Workspace 根用 `pnpm run dev <成员 ID> cli-run "--" scaffold status --json` 运行真实命令。PowerShell 调用 `pnpm.ps1` 时请保留 `"--"` 的引号。`debug` 接受相同参数。入口 `cli` 可查看帮助。

[产品命令示例](references/product-command.md)覆盖基于领域的错误映射、配置优先级、超时及取消和真实进程测试。按项目接口规格实施。

交回命令到用例的对应关系、实际运行的测试和宿主证据。
