# bifang-skills-for-cli

Rust 命令行项目能力包。默认采用单 Crate 扁平结构，Clap 处理参数和帮助，Tokio 托管异步入口；仅当业务需要 Rust 实现且会被其他程序复用时，再提取共享领域库。中性脚手架提供 `scaffold status`、`--help`、`--version` 和可非交互调用的 JSON 输出。

同一产品同时提供 CLI 与 MCP 时，两端调用同一份领域库。 [CLI 与 MCP 共用领域库](.agents/skills/desktop-add-cli-adapter/references/cli-mcp-shared-core.md)

## 本地体验

需要平级的 `bifang-skills-for-rust`、Node.js 和其共享 Rust 模板要求的工具链。选择一个尚未创建的目录。共享能力包位于其他位置时，在创建与检查命令追加 `--rust-core <能力包目录>`。

```sh
node scaffold.mjs create /tmp/example_tool example_tool
node scaffold.mjs check /tmp/example_tool
cd /tmp/example_tool
cargo run -p example_tool_cli -- --help
cargo run -p example_tool_cli -- scaffold status --json
cargo test --workspace
```

## Harness 能力

`cli.adapter` 提供单 Crate 扁平创建、项目结构检查和版本处理，沿用 `rust.core` 与 `rust.dependency-review`（不强制预先拆出 `_core`）。既有项目接入时从 Cargo 元数据确认所选包和二进制，保留现有名称。`cli.package` 支持项目已启用的 macOS、Windows 或 Linux 原生构建，并从归档副本核对架构、版本、帮助和只读 JSON 命令。既有项目可用 `cli-smoke.json` 注册 JSON 验收入口。

在 Workspace 根运行 `pnpm --silent run dev <成员 ID> cli-run "--" scaffold status --json`。PowerShell 调用 `pnpm.ps1` 时请保留引号，以便将 `--` 传给 Workspace 入口。实施产品命令后，可在 `--` 后传入实际命令和参数，并更新项目根的 `cli-smoke.json`。

在已登记 CLI 能力包的 Harness 根同步。将同步结果的 `cache` 路径传给加载命令。

```sh
node scripts/harness.mjs packs sync --pack cli
node scripts/harness.mjs load --select cli.adapter --cache-dir '<同步结果的 cache 路径>'
```

平级检出联调时运行 `node scripts/harness.mjs load --select cli.adapter --packs-dir ..`。

[CLI 适配器 Skill](.agents/skills/desktop-add-cli-adapter/SKILL.md) · [CLI 打包 Skill](.agents/skills/bifang-package-rust-cli/SKILL.md)
