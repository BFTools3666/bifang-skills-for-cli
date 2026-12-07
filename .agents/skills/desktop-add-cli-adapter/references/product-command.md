# 从中性脚手架实现只读产品命令

本示例用 `status --id sample-report` 演示正式命令如何调用共享 Core。它由下游项目按需采用。中性初始化继续只提供 `scaffold status`。

1. 参考 [Core 示例](../assets/product-command/core.rs)，在共享 Core 实现查询及具名的 `LookupError`。真实项目可用数据源替换示例中的固定记录。Core 负责判断参数和业务状态，CLI 将 `InvalidId` 映射为退出码 `2`，将 `NotFound` 映射为退出码 `3`。标准流和稳定 JSON 信封由 CLI 负责。
2. 参考 [CLI 入口](../assets/product-command/main.rs) 实现子命令及 `--json`。要在临时生成的项目中完整运行示例，可将 Core 和 CLI 示例分别保存为共享 Core 的 `src/lib.rs` 和 CLI 的 `src/main.rs`，并替换 `example_tool_core` 为实际 Core crate 名称。该入口替代原中性命令。给根 `[workspace.dependencies]` 已声明的 Tokio 增加 `signal` 与 `time` features，保留原有 features。
3. 参数 `--timeout-ms` 优先于 `BIFANG_REPORT_TIMEOUT_MS`，其次使用 `--config` 显式指向的 JSON 文件，最后使用默认值 1000 毫秒。首个选中的来源无效时返回 `INVALID_CONFIG`，避免默默使用更低优先级的值。配置格式为 `{"timeout_ms":1000}`。读取外部依赖时使用支持取消的异步调用，并限制请求和应答。命令默认超时返回退出码 `6`，Ctrl-C 返回此示例登记的自定义退出码 `130`。如果命令会产生副作用，在取消前后分别定义幂等、回滚和重试行为。
4. 把 [真实二进制测试](../assets/product-command/cli.rs) 保存为 CLI 成员的 `tests/cli.rs`，把 [测试配置](../assets/product-command/invalid-config.json) 保存为 `tests/invalid-config.json`。把测试中的 `bifang_template_cli_binary` 替换为实际 Cargo `bin` 目标名称。测试覆盖保持 stdin 打开时的结束行为、业务失败与退出码、配置优先级。CLI 入口内的单元测试用受控的 future 验证请求超时和取消分支。涉及文件变更的实际命令另加缺少确认参数时无副作用的用例。
5. 在 CLI 项目根提交 `cli-smoke.json`，如 `{"args":["status","--id","sample-report","--json"]}`。制品检查会启动归档副本并复核 [JSON 契约](cli-contract.md)。该探测使用本地示例记录、进程参数和关闭的 stdin，便于在每个目标平台运行。
