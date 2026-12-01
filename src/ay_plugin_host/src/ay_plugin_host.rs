//! Lean dynamic plugin host (`libloading 0.9`) for `ay`.
//!
//! Discovers and lazily `dlopen`s native `cdylib` plugins (`libay_plugin_<name>.{so,dylib,dll}` or
//! `libaui_abi.{so,dylib,dll}`) so the core `ay` binary stays `< 6 MiB` with zero UI/GPU/JS bloat.

#![allow(unsafe_code)]

use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::slice;

use ay_plugin_abi::{
    AY_PLUGIN_ABI_VERSION, AyPluginBuf, DescribeFn, FreeFn, InvokeFn, cap, status,
};
use libloading::Library;
use serde::Serialize;
use thiserror::Error;

/// Canonical plugin catalog known to `ay plugin install` and `ay plugin list`.
pub const KNOWN_PLUGINS: &[PluginSpec] = &[
    PluginSpec {
        id: "boa",
        crate_name: "ay_boa",
        lib_stem: "ay_boa",
        manifest_rel: "Cargo.toml",
        description: "In-tree disassembled boa-dev/boa 0.22 + Kitesurf interner patch (zero JSC)",
    },
    PluginSpec {
        id: "gpui",
        crate_name: "ay_gpui",
        lib_stem: "ay_gpui",
        manifest_rel: "Cargo.toml",
        description: "Unified GPUI stack (zed/gpui + aui_rune_gpui + rune_motion + gpui_pre_windows hybrid)",
    },
    PluginSpec {
        id: "egui",
        crate_name: "ay_egui",
        lib_stem: "ay_egui",
        manifest_rel: "Cargo.toml",
        description: "In-tree disassembled emilk/egui + aui_craft + Naga 30 WGSL plugin",
    },
    PluginSpec {
        id: "aui",
        crate_name: "aui_abi",
        lib_stem: "aui_abi",
        manifest_rel: "Cargo.toml",
        description: "AUI zero-copy W3C SSR + Tailwind v4 + Naga 30.0.2 WGSL + Taffy 0.16 + Anti-Slop",
    },
    PluginSpec {
        id: "dioxus",
        crate_name: "ay_dioxus",
        lib_stem: "ay_dioxus",
        manifest_rel: "Cargo.toml",
        description: "In-tree disassembled Dioxus 0.8 + rsx! const-builder + ssr + rsx-rosetta + dx autofmt/check",
    },
    PluginSpec {
        id: "dx",
        crate_name: "ay_dioxus",
        lib_stem: "ay_dioxus",
        manifest_rel: "Cargo.toml",
        description: "Dioxus dx RSX check & autofmt (unified in ay_dioxus)",
    },
    PluginSpec {
        id: "blitz",
        crate_name: "ay_blitz",
        lib_stem: "ay_blitz",
        manifest_rel: "Cargo.toml",
        description: "In-tree disassembled DioxusLabs/blitz HTML/CSS/Stylo/Taffy/Parley engine",
    },
];

#[derive(Debug, Clone, Copy, Serialize)]
pub struct PluginSpec {
    pub id: &'static str,
    pub crate_name: &'static str,
    pub lib_stem: &'static str,
    pub manifest_rel: &'static str,
    pub description: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct DiscoveredPlugin {
    pub id: String,
    pub name: String,
    pub version: String,
    pub abi_version: u32,
    pub capabilities: Vec<&'static str>,
    pub path: String,
    pub size_bytes: u64,
}

#[derive(Debug, Error)]
pub enum PluginError {
    #[error("plugin `{name}` is not installed; install it with `ay plugin install {name}`")]
    NotInstalled { name: String },
    #[error("failed to load plugin `{path}`: {source}")]
    LoadFailed {
        path: String,
        #[source]
        source: libloading::Error,
    },
    #[error("plugin `{path}` has incompatible ABI v{found} (expected v{expected})")]
    AbiMismatch {
        path: String,
        found: u32,
        expected: u32,
    },
    #[error("plugin `{name}` invocation `{cmd}` failed (code {code}): {message}")]
    InvokeFailed {
        name: String,
        cmd: String,
        code: i32,
        message: String,
    },
}

/// Platform shared-library filename for a crate stem (e.g. `libay_plugin_boa.so`).
#[must_use]
pub fn library_filename(stem: &str) -> String {
    if cfg!(target_os = "windows") {
        format!("{stem}.dll")
    } else if cfg!(target_os = "macos") {
        format!("lib{stem}.dylib")
    } else {
        format!("lib{stem}.so")
    }
}

/// Look up a known plugin specification by short id (`boa`, `dioxus`, `dx`, `blitz`, `gpui`, `egui`, `aui`).
#[must_use]
pub fn find_spec(id: &str) -> Option<&'static PluginSpec> {
    KNOWN_PLUGINS
        .iter()
        .find(|p| p.id == id || p.crate_name == id)
}

/// Default user plugin install directory (`~/.local/lib/ay/plugins` on Unix, `%LOCALAPPDATA%\ay\plugins` on Windows).
#[must_use]
pub fn default_install_dir() -> PathBuf {
    if let Ok(explicit) = env::var("AY_PLUGIN_DIR")
        && !explicit.is_empty()
    {
        return PathBuf::from(explicit);
    }
    if cfg!(target_os = "windows")
        && let Ok(local) = env::var("LOCALAPPDATA")
    {
        return PathBuf::from(local).join("ay").join("plugins");
    }
    if let Ok(home) = env::var("HOME") {
        return PathBuf::from(home).join(".local/lib/ay/plugins");
    }
    PathBuf::from("plugins")
}

/// Ordered search directories for dynamic plugins.
#[must_use]
pub fn plugin_search_dirs(explicit_dir: Option<&Path>) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Some(d) = explicit_dir {
        dirs.push(d.to_path_buf());
    }
    if let Ok(env_dir) = env::var("AY_PLUGIN_DIR")
        && !env_dir.is_empty()
    {
        dirs.push(PathBuf::from(env_dir));
    }
    dirs.push(default_install_dir());
    if let Ok(exe) = env::current_exe()
        && let Some(exe_dir) = exe.parent()
    {
        dirs.push(exe_dir.join("plugins"));
        dirs.push(exe_dir.to_path_buf());
    }
    if let Ok(cwd) = env::current_dir() {
        for rel in [
            "target/release",
            "target/release-thin",
            "target/dist",
            "target/debug",
        ] {
            dirs.push(cwd.join(rel));
        }
    }
    dirs
}

/// Locate a plugin shared library on disk without loading it.
#[must_use]
pub fn resolve_plugin_path(id: &str, explicit_dir: Option<&Path>) -> Option<PathBuf> {
    let stem = find_spec(id).map_or(id, |s| s.lib_stem);
    let fname = library_filename(stem);
    for dir in plugin_search_dirs(explicit_dir) {
        let candidate = dir.join(&fname);
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

/// A dynamically loaded `ay` plugin library verified against [`AY_PLUGIN_ABI_VERSION`].
pub struct LoadedPlugin {
    _lib: Library,
    path: PathBuf,
    name: String,
    version: String,
    capabilities: u64,
    invoke_fn: InvokeFn,
    free_fn: FreeFn,
}

impl LoadedPlugin {
    /// Load and ABI-verify a plugin shared library from an exact path.
    pub fn load_path(path: &Path) -> Result<Self, PluginError> {
        let path_str = path.display().to_string();
        // SAFETY: `Library::new` invokes OS `dlopen`/`LoadLibrary` on a verified user/installed plugin path.
        let lib = unsafe { Library::new(path) }.map_err(|source| PluginError::LoadFailed {
            path: path_str.clone(),
            source,
        })?;

        // SAFETY: Symbol types match the C-ABI contract exported by `export_ay_plugin!`.
        let describe_fn: DescribeFn = unsafe {
            *lib.get::<DescribeFn>(b"ay_plugin_describe\0")
                .map_err(|source| PluginError::LoadFailed {
                    path: path_str.clone(),
                    source,
                })?
        };
        // SAFETY: Symbol types match the C-ABI contract exported by `export_ay_plugin!`.
        let invoke_fn: InvokeFn = unsafe {
            *lib.get::<InvokeFn>(b"ay_plugin_invoke\0")
                .map_err(|source| PluginError::LoadFailed {
                    path: path_str.clone(),
                    source,
                })?
        };
        // SAFETY: Symbol types match the C-ABI contract exported by `export_ay_plugin!`.
        let free_fn: FreeFn = unsafe {
            *lib.get::<FreeFn>(b"ay_plugin_free\0")
                .map_err(|source| PluginError::LoadFailed {
                    path: path_str.clone(),
                    source,
                })?
        };

        // SAFETY: `describe_fn` returns static metadata with no side effects.
        let desc = unsafe { describe_fn() };
        if desc.abi_version != AY_PLUGIN_ABI_VERSION {
            return Err(PluginError::AbiMismatch {
                path: path_str,
                found: desc.abi_version,
                expected: AY_PLUGIN_ABI_VERSION,
            });
        }

        let name = if desc.name_ptr.is_null() || desc.name_len == 0 {
            String::from("unknown")
        } else {
            // SAFETY: Descriptor points to a valid `'static` UTF-8 slice owned by the loaded library.
            let bytes = unsafe { slice::from_raw_parts(desc.name_ptr, desc.name_len) };
            String::from_utf8_lossy(bytes).into_owned()
        };
        let version = if desc.version_ptr.is_null() || desc.version_len == 0 {
            String::from("0.0.0")
        } else {
            // SAFETY: Descriptor points to a valid `'static` UTF-8 slice owned by the loaded library.
            let bytes = unsafe { slice::from_raw_parts(desc.version_ptr, desc.version_len) };
            String::from_utf8_lossy(bytes).into_owned()
        };

        Ok(Self {
            _lib: lib,
            path: path.to_path_buf(),
            name,
            version,
            capabilities: desc.capabilities,
            invoke_fn,
            free_fn,
        })
    }

    /// Resolve and load a plugin by short id (`boa`, `dioxus`, `dx`, `blitz`, `gpui`, `egui`, `aui`).
    pub fn open(id: &str, explicit_dir: Option<&Path>) -> Result<Self, PluginError> {
        let Some(path) = resolve_plugin_path(id, explicit_dir) else {
            return Err(PluginError::NotInstalled {
                name: id.to_owned(),
            });
        };
        Self::load_path(&path)
    }

    #[must_use]
    pub fn descriptor(&self, id: &str) -> DiscoveredPlugin {
        let size_bytes = fs::metadata(&self.path).map(|m| m.len()).unwrap_or(0);
        DiscoveredPlugin {
            id: id.to_owned(),
            name: self.name.clone(),
            version: self.version.clone(),
            abi_version: AY_PLUGIN_ABI_VERSION,
            capabilities: cap::names(self.capabilities),
            path: self.path.display().to_string(),
            size_bytes,
        }
    }

    /// Invoke a command on the loaded plugin and return the owned UTF-8/binary response bytes.
    pub fn invoke(&self, cmd: &str, payload: &[u8]) -> Result<Vec<u8>, PluginError> {
        let mut out = AyPluginBuf::empty();
        // SAFETY: `cmd` and `payload` slices remain valid for the duration of the FFI call,
        // and `out` is a valid stack pointer written by the plugin.
        let code = unsafe {
            (self.invoke_fn)(
                cmd.as_ptr(),
                cmd.len(),
                payload.as_ptr(),
                payload.len(),
                &mut out,
            )
        };

        let bytes = if !out.ptr.is_null() && out.len > 0 {
            // SAFETY: Plugin populated `out.ptr` with `out.len` readable bytes.
            let copied = unsafe { slice::from_raw_parts(out.ptr, out.len) }.to_vec();
            // SAFETY: Free buffer using the exact allocator inside the same plugin library.
            unsafe { (self.free_fn)(out) };
            copied
        } else {
            if !out.ptr.is_null() {
                // SAFETY: Release empty capacity allocation if present.
                unsafe { (self.free_fn)(out) };
            }
            Vec::new()
        };

        if code == status::OK {
            Ok(bytes)
        } else {
            let message = String::from_utf8_lossy(&bytes).into_owned();
            Err(PluginError::InvokeFailed {
                name: self.name.clone(),
                cmd: cmd.to_owned(),
                code,
                message,
            })
        }
    }
}

/// Discover all currently installed and ABI-valid plugins across search directories.
#[must_use]
pub fn discover_installed(explicit_dir: Option<&Path>) -> Vec<DiscoveredPlugin> {
    let mut found = BTreeMap::new();
    for spec in KNOWN_PLUGINS {
        if let Some(path) = resolve_plugin_path(spec.id, explicit_dir)
            && let Ok(loaded) = LoadedPlugin::load_path(&path)
        {
            found.insert(spec.id.to_owned(), loaded.descriptor(spec.id));
        }
    }
    found.into_values().collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_known_specs_and_platform_filenames() {
        assert_eq!(KNOWN_PLUGINS.len(), 7);
        assert!(find_spec("boa").is_some());
        assert!(find_spec("dioxus").is_some());
        assert!(find_spec("dx").is_some());
        assert!(find_spec("blitz").is_some());
        assert!(find_spec("gpui").is_some());
        assert!(find_spec("egui").is_some());
        assert!(find_spec("aui").is_some());

        let fname = library_filename("ay_plugin_boa");
        assert!(fname.contains("ay_plugin_boa"));
    }

    #[test]
    fn missing_plugin_returns_actionable_install_error() {
        let err = LoadedPlugin::open("nonexistent_plugin_xyz", Some(Path::new("/nonexistent")))
            .err()
            .expect("missing plugin should fail");
        assert!(err.to_string().contains("ay plugin install"));
    }
}
