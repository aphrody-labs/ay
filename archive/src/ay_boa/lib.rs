//! Flat dynamic `cdylib` plugin (`libay_boa`) over in-tree disassembled `src/boa/*`
//! (`boa_engine`, `boa_runtime`, `boa_parser`) — ZERO JavaScriptCore, ZERO WebKit.

#![allow(unsafe_code)]

use std::fs;
use std::path::Path;

use ay_plugin_abi::{cap, export_ay_plugin, status};
use boa_engine::{Context, Script, Source};
use serde::Serialize;

#[derive(Serialize)]
struct EvalResponse {
    ok: bool,
    engine: &'static str,
    version: &'static str,
    value: String,
    value_type: &'static str,
    jobs_drained: bool,
}

fn build_context() -> Result<Context, String> {
    let mut ctx = Context::default();
    boa_runtime::register(
        boa_runtime::extensions::ConsoleExtension::default(),
        None,
        &mut ctx,
    )
    .map_err(|e| format!("boa_runtime register failed: {e}"))?;
    Ok(ctx)
}

fn eval_source(source_text: &str) -> Result<EvalResponse, String> {
    let mut ctx = build_context()?;
    let val = ctx
        .eval(Source::from_bytes(source_text))
        .map_err(|e| format!("JS exception: {e}"))?;
    ctx.run_jobs()
        .map_err(|e| format!("JS job queue error: {e}"))?;

    let value_type = if val.is_undefined() {
        "undefined"
    } else if val.is_null() {
        "null"
    } else if val.is_boolean() {
        "boolean"
    } else if val.is_number() {
        "number"
    } else if val.is_bigint() {
        "bigint"
    } else if val.is_string() {
        "string"
    } else if val.is_symbol() {
        "symbol"
    } else if val.is_callable() {
        "function"
    } else {
        "object"
    };

    Ok(EvalResponse {
        ok: true,
        engine: "boa_engine",
        version: env!("CARGO_PKG_VERSION"),
        value: val.display().to_string(),
        value_type,
        jobs_drained: true,
    })
}

fn handle(cmd: &str, payload: &[u8]) -> Result<Vec<u8>, (i32, String)> {
    let text = std::str::from_utf8(payload).map_err(|e| {
        (
            status::ERR_INVALID_ARG,
            format!("invalid UTF-8 payload: {e}"),
        )
    })?;

    match cmd {
        "info" => serde_json::to_vec(&serde_json::json!({
            "ok": true,
            "plugin": "boa",
            "engine": "boa_engine",
            "version": env!("CARGO_PKG_VERSION"),
            "jsc": false,
            "webkit": false,
            "commands": ["info", "eval", "run", "parse", "compile"],
        }))
        .map_err(|e| (status::ERR_RUNTIME, e.to_string())),
        "eval" => {
            let res = eval_source(text).map_err(|e| (status::ERR_RUNTIME, e))?;
            serde_json::to_vec(&res).map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        "run" => {
            let path = Path::new(text.trim());
            let code = fs::read_to_string(path).map_err(|e| {
                (
                    status::ERR_RUNTIME,
                    format!("failed to read {}: {e}", path.display()),
                )
            })?;
            let res = eval_source(&code).map_err(|e| (status::ERR_RUNTIME, e))?;
            serde_json::to_vec(&res).map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        "parse" => {
            let mut ctx = build_context().map_err(|e| (status::ERR_RUNTIME, e))?;
            let _script = Script::parse(Source::from_bytes(text), None, &mut ctx)
                .map_err(|e| (status::ERR_RUNTIME, format!("parse error: {e}")))?;
            serde_json::to_vec(&serde_json::json!({
                "ok": true,
                "parsed": true,
                "bytes": text.len(),
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        "compile" => {
            let mut ctx = build_context().map_err(|e| (status::ERR_RUNTIME, e))?;
            let script = Script::parse(Source::from_bytes(text), None, &mut ctx)
                .map_err(|e| (status::ERR_RUNTIME, format!("parse error: {e}")))?;
            let _codeblock = script
                .codeblock(&mut ctx)
                .map_err(|e| (status::ERR_RUNTIME, format!("compile error: {e}")))?;
            serde_json::to_vec(&serde_json::json!({
                "ok": true,
                "compiled": true,
                "bytes": text.len(),
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        other => Err((
            status::ERR_UNKNOWN_CMD,
            format!("unknown boa command `{other}` (expected: info, eval, run, parse, compile)"),
        )),
    }
}

export_ay_plugin!(
    name: "boa",
    version: env!("CARGO_PKG_VERSION"),
    caps: cap::JS_ENGINE,
    handler: handle
);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_and_drains_promises() {
        let r = eval_source("1 + 2 * 21").expect("eval ok");
        assert_eq!(r.value, "43");
        assert!(r.jobs_drained);
    }
}
