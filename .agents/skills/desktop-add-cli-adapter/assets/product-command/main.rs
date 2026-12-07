use std::{
    env,
    fs::{self, File},
    future::Future,
    io::{Read, Write},
    num::NonZeroU64,
    path::{Path, PathBuf},
    process::ExitCode,
    time::Duration,
};

use clap::{Parser, Subcommand};
use serde::Deserialize;
use serde_json::{Value, json};

use example_tool_core::{LookupError, Report, report_status};

#[derive(Parser)]
#[command(name = env!("CARGO_BIN_NAME"), version = concat!("v", env!("CARGO_PKG_VERSION")))]
struct Cli {
    #[arg(long, global = true)]
    json: bool,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Read a report status by ID without making changes.
    Status {
        #[arg(long)]
        id: String,
        #[arg(long)]
        timeout_ms: Option<NonZeroU64>,
        #[arg(long)]
        config: Option<PathBuf>,
    },
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Config {
    timeout_ms: NonZeroU64,
}

#[derive(Debug, PartialEq, Eq)]
enum Failure {
    InvalidArgument,
    InvalidConfig,
    InvalidReportId,
    ReportNotFound,
    TimedOut,
    Interrupted,
    SignalUnavailable,
}

impl Failure {
    fn outcome(self) -> (u8, &'static str, &'static str) {
        match self {
            Self::InvalidArgument => (2, "INVALID_ARGUMENT", "Check --help for valid arguments."),
            Self::InvalidConfig => (2, "INVALID_CONFIG", "Check the timeout setting."),
            Self::InvalidReportId => (2, "INVALID_REPORT_ID", "Report ID has invalid characters."),
            Self::ReportNotFound => (3, "REPORT_NOT_FOUND", "The report was not found."),
            Self::TimedOut => (
                6,
                "DEPENDENCY_TIMEOUT",
                "The report lookup exceeded its deadline.",
            ),
            Self::Interrupted => (130, "INTERRUPTED", "The report lookup was cancelled."),
            Self::SignalUnavailable => (
                70,
                "SIGNAL_UNAVAILABLE",
                "Could not register interruption handling.",
            ),
        }
    }
}

impl From<LookupError> for Failure {
    fn from(error: LookupError) -> Self {
        match error {
            LookupError::InvalidId => Self::InvalidReportId,
            LookupError::NotFound => Self::ReportNotFound,
        }
    }
}

fn config_timeout(file: &Path) -> Result<NonZeroU64, Failure> {
    const MAX_BYTES: u64 = 16 * 1024;
    let invalid = |_| Failure::InvalidConfig;
    if !fs::metadata(file).map_err(invalid)?.is_file() {
        return Err(Failure::InvalidConfig);
    }
    let mut bytes = Vec::new();
    File::open(file)
        .map_err(invalid)?
        .take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(invalid)?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err(Failure::InvalidConfig);
    }
    Ok(serde_json::from_slice::<Config>(&bytes)
        .map_err(|_| Failure::InvalidConfig)?
        .timeout_ms)
}

fn resolve_timeout(flag: Option<NonZeroU64>, file: Option<&Path>) -> Result<Duration, Failure> {
    let milliseconds = if let Some(value) = flag {
        value
    } else if let Some(value) = env::var_os("BIFANG_REPORT_TIMEOUT_MS") {
        value
            .to_str()
            .and_then(|text| text.parse().ok())
            .ok_or(Failure::InvalidConfig)?
    } else if let Some(file) = file {
        config_timeout(file)?
    } else {
        return Ok(Duration::from_secs(1));
    };
    // Bound deadlines so that invalid configuration cannot overflow the runtime clock.
    if milliseconds.get() > 60_000 {
        return Err(Failure::InvalidConfig);
    }
    Ok(Duration::from_millis(milliseconds.get()))
}

async fn run_lookup<F, C>(operation: F, cancel: C, timeout: Duration) -> Result<Report, Failure>
where
    F: Future<Output = Result<Report, LookupError>>,
    C: Future<Output = std::io::Result<()>>,
{
    tokio::select! {
        interrupt = cancel => Err(if interrupt.is_ok() { Failure::Interrupted } else { Failure::SignalUnavailable }),
        result = tokio::time::timeout(timeout, operation) => result.map_err(|_| Failure::TimedOut)?.map_err(Failure::from),
    }
}

fn emit(machine: bool, command: &str, result: Result<Report, Failure>) -> ExitCode {
    let (status, data, error, message) = match result {
        Ok(report) => (
            0,
            json!({"id": report.id, "available": report.available}),
            Value::Null,
            format!("{} available={}", report.id, report.available),
        ),
        Err(failure) => {
            let (status, code, message) = failure.outcome();
            (
                status,
                Value::Null,
                json!({"code": code, "message": message}),
                message.to_owned(),
            )
        }
    };
    let written = if machine {
        let mut output = std::io::stdout().lock();
        let envelope = json!({
            "ok": status == 0, "data": data, "error": error,
            "meta": {"schemaVersion": "1", "command": command, "timestamp": jiff::Timestamp::now().to_string()},
        });
        serde_json::to_writer(&mut output, &envelope).is_ok() && writeln!(output).is_ok()
    } else if status == 0 {
        writeln!(std::io::stdout().lock(), "{message}").is_ok()
    } else {
        writeln!(std::io::stderr().lock(), "{message}").is_ok()
    };
    if written {
        ExitCode::from(status)
    } else {
        ExitCode::from(70)
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> ExitCode {
    let machine = env::args_os()
        .skip(1)
        .take_while(|arg| arg != "--")
        .any(|arg| arg == "--json");
    let cli = match Cli::try_parse() {
        Ok(cli) => cli,
        Err(error) if machine && error.use_stderr() => {
            return emit(true, "cli.parse", Err(Failure::InvalidArgument));
        }
        Err(error) => {
            let status = u8::try_from(error.exit_code()).unwrap_or(70);
            let _ = error.print();
            return ExitCode::from(status);
        }
    };
    let Command::Status {
        id,
        timeout_ms,
        config,
    } = cli.command;
    let result = match resolve_timeout(timeout_ms, config.as_deref()) {
        Ok(timeout) => {
            run_lookup(
                async { report_status(&id) },
                tokio::signal::ctrl_c(),
                timeout,
            )
            .await
        }
        Err(error) => Err(error),
    };
    emit(cli.json, "status", result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::future::{pending, ready};

    #[tokio::test]
    async fn deadline_and_cancellation_return_different_errors() {
        let deadline = Duration::from_millis(1);
        assert_eq!(
            run_lookup(pending(), pending(), deadline).await,
            Err(Failure::TimedOut)
        );
        assert_eq!(
            run_lookup(pending(), ready(Ok(())), deadline).await,
            Err(Failure::Interrupted)
        );
    }
}
