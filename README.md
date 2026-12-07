# bifang-skills-for-cli

Rust 命令行项目能力包。Clap 处理参数和帮助，Tokio 托管异步入口，共用 Rust Core 提供业务用例。中性脚手架提供 `scaffold status`、`--help`、`--version` 和可非交互调用的 JSON 输出。

## 本地体验

需要平级的 `bifang-skills-for-rust`、Node.js 和其共享 Rust 模板要求的工具链。选择一个尚未创建的目录。共享能力包位于其他位置时，在创建与检查命令追加 `--rust-core <能力包目录>`。

```sh
node scaffold.mjs create /tmp/bifang_cli_demo bifang_cli_demo
node scaffold.mjs check /tmp/bifang_cli_demo
cd /tmp/bifang_cli_demo
cargo run -p bifang_cli_demo_cli -- --help
cargo run -p bifang_cli_demo_cli -- scaffold status --json
cargo test --workspace
```

## Harness 能力

`cli.adapter` 提供创建、项目结构检查和版本处理，沿用 `rust.core` 与 `rust.dependency-review`。自动接入读取 Cargo 工作区的 CLI 接口声明，以 `<项目 ID>_cli` 成员目录为候选，再用 Cargo 元数据核对二进制和共享 Core。`cli.package` 提供项目已启用的 macOS、Windows 或 Linux 原生二进制构建，以及归档副本的版本核对。

在已登记 CLI 能力包的 Harness 根同步。将同步结果的 `cache` 路径传给加载命令。

```sh
node scripts/harness.mjs packs sync --pack cli
node scripts/harness.mjs load --select cli.adapter --cache-dir '<同步结果的 cache 路径>'
```

平级检出联调时运行 `node scripts/harness.mjs load --select cli.adapter --packs-dir ..`。

[CLI 适配器 Skill](.agents/skills/desktop-add-cli-adapter/SKILL.md) · [CLI 打包 Skill](.agents/skills/bifang-package-rust-cli/SKILL.md)
