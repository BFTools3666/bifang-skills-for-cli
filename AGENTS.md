# bifang-skills-for-cli

本规则适用于本能力包源码。维护本机脚手架、命令行契约和原生打包入口时，复用 `rust.core`、`rust.dependency-review` 和设备 Cargo 设置。默认生成单 Crate 扁平结构，不强制预先拆分 `_core`。

- 日常源码在 `main` 上维护。获授权后按已配置的远端和分支完成交付。
- 验证变更时使用 `node --test` 检查脚手架，在新生成的项目中执行 `cargo fmt --all --check`、`cargo clippy --workspace --all-targets -- -D warnings` 和 `cargo test --workspace`。
