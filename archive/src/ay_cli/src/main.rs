//! Lean `ay` CLI — Pure-Rust zero-WebKit, zero-JSC runtime, depot tools, bridge, and lazy `cdylib`
//! dynamic plugin dispatcher (`#![forbid(unsafe_code)]`).
//!
//! Dual-binary architecture: `bun`/`bun.exe` stays stock upstream canary, while `ay`/`ay.exe` stays
//! `< 6 MiB` stripped (~56 crates) and lazily `dlopen`s `boa`, `dioxus`, `dx`, `blitz`, `gpui`,
//! `egui`, and `aui` plugins on demand without bloating the core binary.

#![forbid(unsafe_code)]

mod completions;
mod graph;
mod style;

use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode};

use ay_bridge::{hvsock_service_guid, probe as probe_bridge, win_to_wsl_path, wsl_to_win_unc};
use ay_depot::{
    DOCS_SOURCES, Purl, RUST_DEPOT_REPOS, analyze_cargo_lock, audit_nix_cachyos,
    probe_all_backends, tuned_cargo_config,
};
use ay_plugin_host::{
    KNOWN_PLUGINS, LoadedPlugin, default_install_dir, discover_installed, find_spec,
    library_filename,
};
use clap::{CommandFactory, Parser, Subcommand};
use completions::ShellKind;
use serde::Serialize;
use style::{CARGO_STYLING, OutputFormat, emit_error};

#[derive(Parser, Debug)]
#[command(
    name = "ay",
    version = env!("CARGO_PKG_VERSION"),
    about = "Lean zero-JSC Rust runtime, depot, bridge & dynamic plugin host (boa, dioxus, dx, blitz, gpui, egui, aui)",
    styles = CARGO_STYLING,
    arg_required_else_help = true
)]
struct Cli {
    /// Output format (`auto` emits JSON when piped).
    #[arg(short = 'f', long, global = true, default_value = "auto", value_enum)]
    format: OutputFormat,

    /// Emit machine-readable JSON output.
    #[arg(long, global = true)]
    json: bool,

    /// Optional explicit directory to search for `libay_plugin_*.{so,dylib,dll}`.
    #[arg(long, global = true)]
    plugin_dir: Option<PathBuf>,

    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand, Debug)]
enum Commands {
    /// Check toolchains, zero-JSC/zero-WebKit invariant, and discovered dynamic plugins.
    Doctor,
    /// Manage lazy-loaded `cdylib` plugins (`boa`, `dioxus`, `dx`, `blitz`, `gpui`, `egui`, `aui`).
    Plugin {
        #[command(subcommand)]
        action: PluginCommand,
    },
    /// Evaluate JavaScript via dynamically loaded `boa` plugin (`boa_engine 0.22`, zero JSC).
    Eval { code: String },
    /// Run a JavaScript file via dynamically loaded `boa` plugin (`boa_engine 0.22`, zero JSC).
    Run { file: PathBuf },
    /// Dispatch a command to the dynamically loaded `dioxus` plugin (`ssr`, `rsx-to-tsx`, `info`).
    Native {
        #[arg(default_value = "info")]
        cmd: String,
        #[arg(default_value = "")]
        payload: String,
    },
    /// Dispatch a command to the dynamically loaded `dx` plugin (`check`, `fmt`, `hot-reload`, `info`).
    Dx {
        #[arg(default_value = "info")]
        cmd: String,
        #[arg(default_value = "")]
        payload: String,
    },
    /// Dispatch a command to the dynamically loaded `blitz` HTML/CSS/Stylo/Taffy plugin (`parse`, `info`).
    Blitz {
        #[arg(default_value = "info")]
        cmd: String,
        #[arg(default_value = "")]
        payload: String,
    },
    /// Dispatch a command to the dynamically loaded unified `gpui` plugin (`probe`, `hybrid-check`, `info`).
    Gpui {
        #[arg(default_value = "probe")]
        cmd: String,
        #[arg(default_value = "")]
        payload: String,
    },
    /// Dispatch a command to the dynamically loaded Craft/`egui` plugin (`frame`, `validate-wgsl`, `info`).
    Egui {
        #[arg(default_value = "info")]
        cmd: String,
        #[arg(default_value = "")]
        payload: String,
    },
    /// Dispatch a command to the dynamically loaded `aui` (`libaui_abi`) plugin (`compile`, `validate-wgsl`, `info`).
    Ui {
        #[arg(default_value = "info")]
        cmd: String,
        #[arg(default_value = "")]
        payload: String,
    },
    /// Compute Bun Wyhash (64-bit) of a file or UTF-8 string.
    Hash {
        /// File path or literal string (if `--text` is set).
        input: String,
        #[arg(long)]
        text: bool,
    },
    /// Analyze Cargo workspace DAG (Kahn cycle check, orphans, isolated crates) + optional `fallow` TS graph.
    Graph {
        /// Workspace root path (defaults to current directory).
        #[arg(default_value = ".")]
        path: PathBuf,
        /// Include TypeScript dead-code & cycle summary via `fallow`.
        #[arg(long)]
        ts: bool,
    },
    /// List canonical Rust-lang depot repositories and docs-provider sources.
    Depot {
        #[arg(long)]
        docs: bool,
        #[arg(long)]
        cargo_config: Option<String>,
    },
    /// Audit a Cargo.lock for duplicate crate versions and forbidden C++ JS/WebKit engines.
    LockAudit {
        #[arg(default_value = "Cargo.lock")]
        path: PathBuf,
    },
    /// Universal 10-ecosystem package manager diagnostics, PURL parsing, and Nix+CachyOS audit.
    Pkg {
        #[command(subcommand)]
        action: PkgCommand,
    },
    /// WSL/WHPX <-> Windows kernel, GPU, Wayland, Binder, hvsock/AF_VSOCK, and sysctl bridge.
    Bridge {
        #[command(subcommand)]
        action: BridgeCommand,
    },
    /// Run `cargo fmt --all --check`, `cargo clippy` (`-D warnings`), and `cargo test` on default core crates.
    Check,
    /// Generate shell completions.
    Completions { shell: ShellKind },
}

#[derive(Subcommand, Debug)]
enum PluginCommand {
    /// List all known plugins and show which ones are currently installed on disk.
    List,
    /// Build and install one plugin (`boa`, `dioxus`, `dx`, `blitz`, `gpui`, `egui`, `aui`, or `all`).
    Install {
        name: String,
        #[arg(long)]
        debug: bool,
    },
}

#[derive(Subcommand, Debug)]
enum PkgCommand {
    /// Probe all 10 package/store/plugin ecosystems on this host.
    Doctor,
    /// Parse and normalize an ECMA-427 package URL (`pkg:<eco>/...`) with Bun Wyhash key.
    Purl { raw: String },
    /// Audit live host environment for Nix + CachyOS conflicts (PATH, glibc, Vulkan/nixGL, portals, hyprpm).
    NixAudit,
}

#[derive(Subcommand, Debug)]
enum BridgeCommand {
    /// Probe live kernel, `/dev/dxg`, `/dev/dri`, `/dev/binderfs`, `/dev/kvm`, `/dev/vsock`, Wayland, and sysctl mesh.
    Probe,
    /// Convert a POSIX WSL path to a Windows `\\wsl.localhost\<distro>\...` UNC path.
    WinPath { path: String },
    /// Convert a Windows drive path (`C:\...`) to a WSL `/mnt/<drive>/...` path.
    WslPath { path: String },
    /// Map a Linux `AF_VSOCK` port (`u32`) to its Microsoft `AF_HYPERV` (`hvsock`) service GUID.
    HvsockGuid { port: u32 },
}

#[derive(Serialize)]
struct DoctorOut {
    binary: &'static str,
    version: &'static str,
    webkit: bool,
    jsc: bool,
    vital_cpp: bool,
    cargo: bool,
    bun: bool,
    depot_repos: usize,
    docs_sources: usize,
    plugin_install_dir: String,
    plugins_installed: Vec<String>,
}

fn dispatch_plugin(
    plugin_id: &str,
    cmd: &str,
    payload: &[u8],
    plugin_dir: Option<&Path>,
    json_mode: bool,
) -> ExitCode {
    let loaded = match LoadedPlugin::open(plugin_id, plugin_dir) {
        Ok(p) => p,
        Err(e) => {
            return emit_error(
                "PLUGIN_LOAD_FAILED",
                e.to_string(),
                format!("Run `ay plugin install {plugin_id}` or pass `--plugin-dir <dir>`"),
                json_mode,
            );
        }
    };
    match loaded.invoke(cmd, payload) {
        Ok(bytes) => {
            let text = String::from_utf8_lossy(&bytes);
            if !text.is_empty() {
                println!("{text}");
            }
            ExitCode::SUCCESS
        }
        Err(e) => emit_error(
            "PLUGIN_INVOKE_FAILED",
            e.to_string(),
            format!("Inspect `ay {plugin_id} info` for supported commands"),
            json_mode,
        ),
    }
}

fn install_one_plugin(id: &str, debug: bool, json_mode: bool) -> Result<PathBuf, ExitCode> {
    let Some(spec) = find_spec(id) else {
        return Err(emit_error(
            "UNKNOWN_PLUGIN",
            format!("unknown plugin `{id}`"),
            "Valid plugins: boa, dioxus, dx, blitz, gpui, egui, aui, all",
            json_mode,
        ));
    };

    let mut args = vec![
        "build",
        "--manifest-path",
        spec.manifest_rel,
        "-p",
        spec.crate_name,
    ];
    if !debug {
        args.push("--release");
    }
    let status = Command::new("cargo").args(&args).status();
    if !status.is_ok_and(|s| s.success()) {
        return Err(emit_error(
            "PLUGIN_BUILD_FAILED",
            format!("cargo {} failed", args.join(" ")),
            "Run from the `ay` workspace root and check compiler diagnostics",
            json_mode,
        ));
    }

    // Resolve actual Cargo target directory via `cargo metadata` (respects custom build-dir)
    let meta_out = Command::new("cargo")
        .args([
            "metadata",
            "--manifest-path",
            spec.manifest_rel,
            "--no-deps",
            "--format-version",
            "1",
        ])
        .output();
    let target_dir = meta_out
        .ok()
        .and_then(|o| serde_json::from_slice::<serde_json::Value>(&o.stdout).ok())
        .and_then(|v| v.get("target_directory")?.as_str().map(PathBuf::from))
        .unwrap_or_else(|| PathBuf::from("target"));

    let profile = if debug { "debug" } else { "release" };
    let fname = library_filename(spec.lib_stem);
    let built_path = target_dir.join(profile).join(&fname);
    if !built_path.is_file() {
        return Err(emit_error(
            "PLUGIN_ARTIFACT_MISSING",
            format!("expected built plugin at {}", built_path.display()),
            "Verify crate builds a `cdylib` target",
            json_mode,
        ));
    }

    let install_dir = default_install_dir();
    if let Err(e) = fs::create_dir_all(&install_dir) {
        return Err(emit_error(
            "PLUGIN_INSTALL_DIR_FAILED",
            format!("{}: {e}", install_dir.display()),
            "Check write permissions or set AY_PLUGIN_DIR",
            json_mode,
        ));
    }
    let dst = install_dir.join(&fname);
    if let Err(e) = fs::copy(&built_path, &dst) {
        return Err(emit_error(
            "PLUGIN_COPY_FAILED",
            format!("{} -> {}: {e}", built_path.display(), dst.display()),
            "Check disk space and permissions",
            json_mode,
        ));
    }
    Ok(dst)
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    let json_mode = cli.format.wants_json(cli.json);
    let pdir = cli.plugin_dir.as_deref();

    match cli.command {
        Commands::Doctor => {
            let installed = discover_installed(pdir);
            let out = DoctorOut {
                binary: "ay",
                version: env!("CARGO_PKG_VERSION"),
                webkit: false,
                jsc: false,
                vital_cpp: true,
                cargo: which::which("cargo").is_ok(),
                bun: which::which("bun").is_ok(),
                depot_repos: RUST_DEPOT_REPOS.len(),
                docs_sources: DOCS_SOURCES.len(),
                plugin_install_dir: default_install_dir().display().to_string(),
                plugins_installed: installed.into_iter().map(|p| p.id).collect(),
            };
            println!("{}", serde_json::to_string_pretty(&out).unwrap_or_default());
            ExitCode::SUCCESS
        }
        Commands::Plugin { action } => match action {
            PluginCommand::List => {
                let installed = discover_installed(pdir);
                println!(
                    "{}",
                    serde_json::to_string_pretty(&serde_json::json!({
                        "install_dir": default_install_dir().display().to_string(),
                        "installed": installed,
                        "catalog": KNOWN_PLUGINS,
                    }))
                    .unwrap_or_default()
                );
                ExitCode::SUCCESS
            }
            PluginCommand::Install { name, debug } => {
                let targets: Vec<&str> = if name == "all" {
                    KNOWN_PLUGINS.iter().map(|p| p.id).collect()
                } else {
                    vec![name.as_str()]
                };
                let mut installed_paths = Vec::new();
                for t in targets {
                    match install_one_plugin(t, debug, json_mode) {
                        Ok(p) => installed_paths
                            .push(serde_json::json!({ "id": t, "path": p.display().to_string() })),
                        Err(code) => return code,
                    }
                }
                println!(
                    "{}",
                    serde_json::to_string_pretty(
                        &serde_json::json!({ "ok": true, "installed": installed_paths })
                    )
                    .unwrap_or_default()
                );
                ExitCode::SUCCESS
            }
        },
        Commands::Eval { code } => dispatch_plugin("boa", "eval", code.as_bytes(), pdir, json_mode),
        Commands::Run { file } => dispatch_plugin(
            "boa",
            "run",
            file.to_string_lossy().as_bytes(),
            pdir,
            json_mode,
        ),
        Commands::Native { cmd, payload } => {
            dispatch_plugin("dioxus", &cmd, payload.as_bytes(), pdir, json_mode)
        }
        Commands::Dx { cmd, payload } => {
            dispatch_plugin("dx", &cmd, payload.as_bytes(), pdir, json_mode)
        }
        Commands::Blitz { cmd, payload } => {
            dispatch_plugin("blitz", &cmd, payload.as_bytes(), pdir, json_mode)
        }
        Commands::Gpui { cmd, payload } => {
            dispatch_plugin("gpui", &cmd, payload.as_bytes(), pdir, json_mode)
        }
        Commands::Egui { cmd, payload } => {
            dispatch_plugin("egui", &cmd, payload.as_bytes(), pdir, json_mode)
        }
        Commands::Ui { cmd, payload } => {
            dispatch_plugin("aui", &cmd, payload.as_bytes(), pdir, json_mode)
        }
        Commands::Hash { input, text } => {
            let bytes = if text {
                input.into_bytes()
            } else {
                match fs::read(&input) {
                    Ok(b) => b,
                    Err(e) => {
                        return emit_error(
                            "HASH_READ_FAILED",
                            format!("{input}: {e}"),
                            "Pass --text for literal strings",
                            json_mode,
                        );
                    }
                }
            };
            let h = bun_wyhash::hash(&bytes);
            println!(
                "{}",
                serde_json::json!({ "wyhash": format!("0x{h:016x}"), "bytes": bytes.len() })
            );
            ExitCode::SUCCESS
        }
        Commands::Depot { docs, cargo_config } => {
            if let Some(cpu) = cargo_config {
                print!("{}", tuned_cargo_config(&cpu));
            } else if docs {
                println!(
                    "{}",
                    serde_json::to_string_pretty(DOCS_SOURCES).unwrap_or_default()
                );
            } else {
                println!(
                    "{}",
                    serde_json::to_string_pretty(RUST_DEPOT_REPOS).unwrap_or_default()
                );
            }
            ExitCode::SUCCESS
        }
        Commands::LockAudit { path } => {
            let raw = match fs::read_to_string(&path) {
                Ok(s) => s,
                Err(e) => {
                    return emit_error(
                        "LOCK_READ_FAILED",
                        format!("{}: {e}", path.display()),
                        "Pass path to a valid Cargo.lock",
                        json_mode,
                    );
                }
            };
            let audit = analyze_cargo_lock(&raw);
            let ok = audit.forbidden_engines.is_empty();
            println!(
                "{}",
                serde_json::to_string_pretty(&audit).unwrap_or_default()
            );
            if ok {
                ExitCode::SUCCESS
            } else {
                ExitCode::FAILURE
            }
        }
        Commands::Pkg { action } => match action {
            PkgCommand::Doctor => {
                let probes = probe_all_backends();
                println!(
                    "{}",
                    serde_json::to_string_pretty(&probes).unwrap_or_default()
                );
                ExitCode::SUCCESS
            }
            PkgCommand::Purl { raw } => match Purl::parse(&raw) {
                Ok(p) => {
                    println!(
                        "{}",
                        serde_json::json!({
                            "canonical": p.to_string(),
                            "wyhash": format!("0x{:016x}", p.wyhash()),
                            "parsed": p
                        })
                    );
                    ExitCode::SUCCESS
                }
                Err(e) => emit_error(
                    "INVALID_PURL",
                    e.to_string(),
                    "Expected `pkg:<ecosystem>/[namespace/]name[@version][?k=v][#subpath]`",
                    json_mode,
                ),
            },
            PkgCommand::NixAudit => {
                let report = audit_nix_cachyos();
                println!(
                    "{}",
                    serde_json::to_string_pretty(&report).unwrap_or_default()
                );
                if report.clean {
                    ExitCode::SUCCESS
                } else {
                    ExitCode::FAILURE
                }
            }
        },
        Commands::Bridge { action } => match action {
            BridgeCommand::Probe => {
                let report = probe_bridge();
                println!(
                    "{}",
                    serde_json::to_string_pretty(&report).unwrap_or_default()
                );
                ExitCode::SUCCESS
            }
            BridgeCommand::WinPath { path } => {
                let distro =
                    std::env::var("WSL_DISTRO_NAME").unwrap_or_else(|_| "cachyos".to_owned());
                println!("{}", wsl_to_win_unc(&path, &distro));
                ExitCode::SUCCESS
            }
            BridgeCommand::WslPath { path } => match win_to_wsl_path(&path) {
                Some(p) => {
                    println!("{p}");
                    ExitCode::SUCCESS
                }
                None => emit_error(
                    "INVALID_WIN_PATH",
                    format!("not a Windows drive path: `{path}`"),
                    "Expected e.g. `C:\\Users\\ay\\src`",
                    json_mode,
                ),
            },
            BridgeCommand::HvsockGuid { port } => {
                println!("{}", hvsock_service_guid(port));
                ExitCode::SUCCESS
            }
        },
        Commands::Graph { path, ts } => match graph::analyze_workspace(&path, ts) {
            Ok(report) => {
                println!(
                    "{}",
                    serde_json::to_string_pretty(&report).unwrap_or_default()
                );
                if report.acyclic {
                    ExitCode::SUCCESS
                } else {
                    ExitCode::FAILURE
                }
            }
            Err(e) => emit_error(
                "GRAPH_FAILED",
                e,
                "Pass a valid Cargo workspace directory",
                json_mode,
            ),
        },
        Commands::Check => {
            for args in [
                &["fmt", "--all", "--", "--check"][..],
                &[
                    "clippy",
                    "--all-targets",
                    "--no-deps",
                    "--",
                    "-D",
                    "warnings",
                ][..],
                &["test"][..],
            ] {
                let status = Command::new("cargo").args(args).status();
                if !status.is_ok_and(|s| s.success()) {
                    return emit_error(
                        "CARGO_CHECK_FAILED",
                        format!("cargo {} failed", args.join(" ")),
                        "Fix reported diagnostics",
                        json_mode,
                    );
                }
            }
            ExitCode::SUCCESS
        }
        Commands::Completions { shell } => {
            let mut cmd = Cli::command();
            shell.generate(&mut cmd, &mut std::io::stdout());
            ExitCode::SUCCESS
        }
    }
}
