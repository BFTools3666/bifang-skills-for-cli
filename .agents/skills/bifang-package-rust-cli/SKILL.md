---
name: bifang-package-rust-cli
description: 在当前原生宿主构建并核验 Rust CLI 可执行文件，适用于显式打包和候选验收。
---

# 打包 Rust CLI

通过 [打包表单](references/package-form.json) 确认目标二进制、源码版本、系统和架构。先按 [CLI 适配器](../desktop-add-cli-adapter/SKILL.md) 核对直接相关回归。

Harness 已启用本能力时，从 `form package` 读取适用目标，再用 `build` 预览并按摘要执行。归档副本须通过可执行文件架构、`--version` 和 `--help` 检查，最终目录和摘要由 Harness 的制品清单提供。

既有 CLI 保留其二进制名称，`--version` 可输出带或不带 `v` 的 SemVer。读到的版本与 Cargo 版本不同会阻断打包。既有命令未提供可识别版本时，制品清单记录版本探测跳过，架构和帮助仍须通过。

CLI 初始化会写入 `cli-smoke.json`，声明中性状态查询。实施产品命令时，同步在项目根将其更新为选定的只读命令，例如 `{"args":["status","--json"]}`。命令须离线运行，无需凭据、交互输入或本机配置，并返回退出码 `0` 和成功 JSON 信封。Harness 直接传递参数，关闭 stdin，限制时间和输出大小。探测结果写入清单。旧项目可以补交该文件，缺少配置且无法核对原始中性模板时在清单记录 JSON 探测跳过。

独立项目可使用项目已确认的构建入口。常规 Cargo 布局使用 `cargo build --release -p <package> --bin <binary> --message-format=json-render-diagnostics`。项目采用 tracked 锁策略时追加 `--locked`。从本次 Cargo 的 compiler-artifact 记录读取可执行文件，核对实际架构、版本、摘要及关闭 stdin 后的启动行为。

面向终端用户交付时，说明如何核对归档摘要、把二进制放到用户已加入 `PATH` 的目录、运行 `--version` 核对安装，以及升级时如何替换和卸载时如何移除文件。需要 Shell 补全或 man 页时，从同一份 Clap 命令树生成，并按实际支持的 Shell 和平台验证。[Clap 补全](https://docs.rs/clap_complete/latest/clap_complete/) · [Clap man 页](https://docs.rs/clap_mangen/latest/clap_mangen/)

交回源码提交、实际构建目标、制品与验证证据。
