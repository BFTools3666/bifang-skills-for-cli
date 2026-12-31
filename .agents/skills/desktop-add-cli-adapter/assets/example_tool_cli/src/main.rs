//! 中性 CLI 的进程入口；默认采用单 crate 结构，跨程序复用时再提取共享领域库。

mod adapter;

/// 建立 Tokio 运行时并把完整命令处理委托给 CLI 适配器。
#[tokio::main(flavor = "current_thread")]
async fn main() -> std::process::ExitCode {
    adapter::run().await
}
