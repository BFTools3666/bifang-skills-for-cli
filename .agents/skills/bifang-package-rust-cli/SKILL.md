---
name: bifang-package-rust-cli
description: 在当前原生宿主构建并核验 Rust CLI 可执行文件，适用于显式打包和候选验收。
---

# 打包 Rust CLI

通过 [打包表单](references/package-form.json) 确认目标二进制、源码版本、系统和架构。先按 [CLI 适配器](../desktop-add-cli-adapter/SKILL.md) 核对直接相关回归。

Harness 已启用本能力时，从 `form package` 读取适用目标，再用 `build` 预览并按摘要执行。归档副本须通过 `--version` 冒烟验证，最终目录和摘要由 Harness 的制品清单提供。

独立项目可使用项目已确认的构建入口。常规 Cargo 布局使用 `cargo build --release -p <package> --bin <binary> --message-format=json-render-diagnostics`。项目采用 tracked 锁策略时追加 `--locked`。从本次 Cargo 的 compiler-artifact 记录读取可执行文件，核对实际架构、版本、摘要及关闭 stdin 后的启动行为。

交回源码提交、实际构建目标、制品与验证证据。
