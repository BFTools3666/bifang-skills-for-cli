use std::{
    path::Path,
    process::{Command, Output, Stdio},
    thread,
    time::{Duration, Instant},
};

use serde_json::Value;

fn status(id: &str) -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_bifang_template_cli_binary"));
    command
        .env_remove("BIFANG_REPORT_TIMEOUT_MS")
        .args(["status", "--id", id, "--json"]);
    command
}

fn json(output: &Output, code: i32) -> Value {
    assert_eq!(output.status.code(), Some(code));
    assert!(output.stderr.is_empty());
    assert_eq!(output.stdout.last(), Some(&b'\n'));
    let value: Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(value["meta"]["command"], "status");
    value
}

#[test]
fn succeeds_without_waiting_for_a_pipe_that_is_still_open() {
    let mut child = status("sample-report")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let stdin = child.stdin.take().unwrap();
    let deadline = Instant::now() + Duration::from_secs(3);
    while child.try_wait().unwrap().is_none() {
        if Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            panic!("the status command waited for stdin");
        }
        thread::sleep(Duration::from_millis(10));
    }
    let result = json(&child.wait_with_output().unwrap(), 0);
    drop(stdin);
    assert_eq!(result["ok"], true);
    assert_eq!(result["data"]["id"], "sample-report");
    assert!(result["error"].is_null());
}

#[test]
fn returns_a_stable_not_found_error_and_exit_status() {
    let output = status("missing-report").output().unwrap();
    let result = json(&output, 3);
    assert_eq!(result["ok"], false);
    assert!(result["data"].is_null());
    assert_eq!(result["error"]["code"], "REPORT_NOT_FOUND");
}

#[test]
fn applies_flag_then_environment_then_explicit_config() {
    let config = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/invalid-config.json");
    let mut command = status("sample-report");
    command.arg("--config").arg(&config);
    let output = command.output().unwrap();
    assert_eq!(json(&output, 2)["error"]["code"], "INVALID_CONFIG");

    command.env("BIFANG_REPORT_TIMEOUT_MS", "1000");
    assert_eq!(json(&command.output().unwrap(), 0)["ok"], true);

    command
        .env("BIFANG_REPORT_TIMEOUT_MS", "invalid")
        .args(["--timeout-ms", "1000"]);
    assert_eq!(json(&command.output().unwrap(), 0)["ok"], true);
}
