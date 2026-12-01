//! Zero-copy reassembly bridge for disassembled `wgpu`, `gpui`, `gpui-kit`
//! (`gpui-component` + `gpuikit` + `gpuix`), and `nsh` ecosystems (`#![forbid(unsafe_code)]`).

#![forbid(unsafe_code)]

use std::fs;
use std::path::{Path, PathBuf};

use aui_core::{
    AuiCatalogHeader, AuiCatalogRecord, AuiNshBackendRecord, CAT_FLAG_ACTIVE, CAT_FLAG_FEATURED,
    CAT_FLAG_GPU_ACCELERATED, CAT_FLAG_ZEROCOPY_VERIFIED, CatalogEntryInput, ECOSYSTEM_GPUI,
    ECOSYSTEM_GPUI_KIT, ECOSYSTEM_NSH, ECOSYSTEM_WGPU, KIND_APP, KIND_SHADER, KIND_STORY,
    KIND_THEME, LayoutBoxSpec, NSH_CAP_ACCESSIBILITY, NSH_CAP_DOCK, NSH_CAP_EMBED_HOST,
    NSH_CAP_FILE_DROP, NSH_CAP_GPU_VIEWS, NSH_CAP_HOT_RELOAD, NSH_CAP_SHADER, NSH_CAP_TAFFY_LAYOUT,
    NSH_CAP_TERMINAL_CELLS, NSH_CAP_TEXT_VIEW, NSH_IDIOM_BROWSER, NSH_IDIOM_DESKTOP,
    NSH_IDIOM_EMBEDDED, NSH_IDIOM_PHONE, NSH_IDIOM_TERMINAL, NshBackendInput, encode_catalog,
    encode_nsh_backends, parse_catalog, parse_nsh_backends, record_str, solve_flexbox_layout,
};
use aui_wgsl::{cross_compile_wgsl, validate_and_reflect_wgsl};
use serde_json::{Value, json};

/// Resolve the `ay` repository root from an optional payload path or workspace directory.
#[must_use]
pub fn resolve_repo_root(payload: &[u8]) -> PathBuf {
    if let Ok(raw) = std::str::from_utf8(payload) {
        let trimmed = raw.trim();
        if !trimmed.is_empty() && !trimmed.starts_with('{') {
            let candidate = PathBuf::from(trimmed);
            if candidate.join("Cargo.toml").exists() {
                return candidate;
            }
        } else if trimmed.starts_with('{')
            && let Ok(val) = serde_json::from_str::<Value>(trimmed)
            && let Some(r) = val.get("root").and_then(Value::as_str)
        {
            let candidate = PathBuf::from(r);
            if candidate.join("Cargo.toml").exists() {
                return candidate;
            }
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        if cwd.join("examples/upstream").exists() {
            return cwd;
        }
        if let Some(parent) = cwd.parent()
            && parent.join("examples/upstream").exists()
        {
            return parent.to_path_buf();
        }
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .and_then(Path::parent)
        .map_or_else(|| PathBuf::from("."), Path::to_path_buf)
}

fn collect_files_with_ext(dir: &Path, ext: &str, out: &mut Vec<PathBuf>) {
    let Ok(rd) = fs::read_dir(dir) else {
        return;
    };
    let mut entries: Vec<PathBuf> = rd.filter_map(|e| e.ok().map(|x| x.path())).collect();
    entries.sort();
    for path in entries {
        if path.is_dir() {
            collect_files_with_ext(&path, ext, out);
        } else if path.extension().and_then(|s| s.to_str()) == Some(ext) {
            out.push(path);
        }
    }
}

fn count_files_recursive(dir: &Path) -> usize {
    let Ok(rd) = fs::read_dir(dir) else {
        return 0;
    };
    let mut total = 0;
    for entry in rd.flatten() {
        let p = entry.path();
        if p.is_dir() {
            total += count_files_recursive(&p);
        } else {
            total += 1;
        }
    }
    total
}

fn rel_str(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
}

/// Zero-copy `wgpu` / `naga 30.0.2` showcase runner validating & cross-compiling
/// real disassembled WGSL showcase shaders from `examples/upstream/wgpu/` (and `gpui/`).
pub fn run_wgpu_showcase(root: &Path, max_shaders: usize) -> Result<Value, String> {
    let mut wgsl_files = Vec::new();
    collect_files_with_ext(
        &root.join("examples/upstream/wgpu/learn-wgpu"),
        "wgsl",
        &mut wgsl_files,
    );
    collect_files_with_ext(
        &root.join("examples/upstream/wgpu/features"),
        "wgsl",
        &mut wgsl_files,
    );
    collect_files_with_ext(
        &root.join("examples/upstream/gpui/shaders"),
        "wgsl",
        &mut wgsl_files,
    );

    let total_discovered = wgsl_files.len();
    let mut validated_count = 0usize;
    let mut cross_compiled_count = 0usize;
    let mut total_spirv_bytes = 0usize;
    let mut total_msl_bytes = 0usize;
    let mut total_hlsl_bytes = 0usize;
    let mut total_glsl_bytes = 0usize;
    let mut samples = Vec::new();
    let mut catalog_entries = Vec::new();

    for path in wgsl_files.iter().take(max_shaders) {
        let Ok(src) = fs::read_to_string(path) else {
            continue;
        };
        let rel = rel_str(root, path);
        let name = path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("shader.wgsl")
            .to_owned();
        let eco = if rel.contains("/gpui/") {
            ECOSYSTEM_GPUI
        } else {
            ECOSYSTEM_WGPU
        };
        let validated = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            validate_and_reflect_wgsl(&src)
        }))
        .ok()
        .and_then(Result::ok);

        if let Some(refl) = validated {
            validated_count += 1;
            let mut flags = CAT_FLAG_ACTIVE | CAT_FLAG_GPU_ACCELERATED | CAT_FLAG_ZEROCOPY_VERIFIED;
            let mut spirv_words = 0usize;
            let compiled = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                cross_compile_wgsl(&src)
            }))
            .ok()
            .and_then(Result::ok);
            if let Some(cc) = compiled {
                cross_compiled_count += 1;
                spirv_words = cc.spirv_words;
                total_spirv_bytes += cc.spirv_bytes;
                total_msl_bytes += cc.msl.len();
                total_hlsl_bytes += cc.hlsl.len();
                total_glsl_bytes += cc.glsl_first_entry.len();
                flags |= CAT_FLAG_FEATURED;
                if samples.len() < 12 {
                    samples.push(json!({
                        "path": rel,
                        "entry_points": cc.reflection.entry_points.len(),
                        "bindings": cc.reflection.bindings.len(),
                        "spirv_magic": format!("0x{:08x}", cc.spirv_magic),
                        "spirv_words": cc.spirv_words,
                        "msl_bytes": cc.msl.len(),
                        "hlsl_bytes": cc.hlsl.len(),
                        "glsl_bytes": cc.glsl_first_entry.len(),
                    }));
                }
            }
            catalog_entries.push(CatalogEntryInput {
                ecosystem: eco,
                kind: KIND_SHADER,
                flags,
                metric: u32::try_from(spirv_words.max(refl.entry_points.len())).unwrap_or(u32::MAX),
                name,
                category: "wgpu-naga-showcase".to_owned(),
                path: rel,
            });
        }
    }

    let zc_bytes = encode_catalog(&catalog_entries);
    let (hdr, recs, _) = parse_catalog(&zc_bytes).map_err(|e| format!("zerocopy verify: {e}"))?;

    Ok(json!({
        "ok": validated_count > 0 && cross_compiled_count > 0,
        "naga_version": "30.0.2 (in-tree)",
        "shaders_discovered": total_discovered,
        "shaders_scanned": wgsl_files.len().min(max_shaders),
        "shaders_validated": validated_count,
        "shaders_cross_compiled_5_targets": cross_compiled_count,
        "total_spirv_bytes": total_spirv_bytes,
        "total_msl_bytes": total_msl_bytes,
        "total_hlsl_bytes": total_hlsl_bytes,
        "total_glsl_bytes": total_glsl_bytes,
        "zerocopy_magic": std::str::from_utf8(&hdr.magic).unwrap_or("AYC1"),
        "zerocopy_header_bytes": size_of::<AuiCatalogHeader>(),
        "zerocopy_record_stride_bytes": size_of::<AuiCatalogRecord>(),
        "zerocopy_records": recs.len(),
        "zerocopy_total_bytes": zc_bytes.len(),
        "bun_wyhash_checksum": format!("0x{:016x}", hdr.checksum.get()),
        "samples": samples,
    }))
}

fn collect_catalog_entries(root: &Path) -> Vec<CatalogEntryInput> {
    let mut entries = Vec::new();

    // 1. Disassembled WGPU / learn-wgpu WGSL shaders
    let mut wgsl_files = Vec::new();
    collect_files_with_ext(
        &root.join("examples/upstream/wgpu"),
        "wgsl",
        &mut wgsl_files,
    );
    for p in wgsl_files {
        let rel = rel_str(root, &p);
        let name = p
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("shader.wgsl")
            .to_owned();
        entries.push(CatalogEntryInput {
            ecosystem: ECOSYSTEM_WGPU,
            kind: KIND_SHADER,
            flags: CAT_FLAG_ACTIVE | CAT_FLAG_GPU_ACCELERATED | CAT_FLAG_ZEROCOPY_VERIFIED,
            metric: u32::try_from(fs::metadata(&p).map_or(0, |m| m.len())).unwrap_or(u32::MAX),
            name,
            category: "wgpu-wgsl".to_owned(),
            path: rel,
        });
    }

    // 2. Real GPUI-Kit themes (`crates/aui_design/data/gpui-themes/*.json`)
    let mut theme_files = Vec::new();
    collect_files_with_ext(
        &root.join("crates/aui_design/data/gpui-themes"),
        "json",
        &mut theme_files,
    );
    for p in theme_files {
        let name = p
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("theme")
            .to_owned();
        entries.push(CatalogEntryInput {
            ecosystem: ECOSYSTEM_GPUI_KIT,
            kind: KIND_THEME,
            flags: CAT_FLAG_ACTIVE | CAT_FLAG_ZEROCOPY_VERIFIED,
            metric: u32::try_from(fs::metadata(&p).map_or(0, |m| m.len())).unwrap_or(u32::MAX),
            name,
            category: "gpui-themes".to_owned(),
            path: rel_str(root, &p),
        });
    }

    // 3. Real GPUI-Component & GPUIKit stories (`examples/upstream/{gpui-component,gpuikit}`)
    for sub in ["gpui-component", "gpuikit"] {
        let mut rs_files = Vec::new();
        collect_files_with_ext(
            &root.join("examples/upstream").join(sub),
            "rs",
            &mut rs_files,
        );
        for p in rs_files {
            let name = p
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("story")
                .to_owned();
            entries.push(CatalogEntryInput {
                ecosystem: ECOSYSTEM_GPUI_KIT,
                kind: KIND_STORY,
                flags: CAT_FLAG_ACTIVE | CAT_FLAG_GPU_ACCELERATED,
                metric: u32::try_from(fs::metadata(&p).map_or(0, |m| m.len())).unwrap_or(u32::MAX),
                name,
                category: sub.to_owned(),
                path: rel_str(root, &p),
            });
        }
    }

    // 4. Official `zed-industries/awesome-gpui` structured projects registry (`projects.json`)
    let awesome_path = root.join("docs/upstream/zed-gpui/awesome-gpui/projects.json");
    if let Ok(raw) = fs::read_to_string(&awesome_path)
        && let Ok(val) = serde_json::from_str::<Value>(&raw)
        && let Some(arr) = val.get("projects").and_then(Value::as_array)
    {
        for item in arr {
            let name = item
                .get("name")
                .and_then(Value::as_str)
                .unwrap_or("gpui-project")
                .to_owned();
            let cat = item
                .get("subcategory")
                .or_else(|| item.get("category"))
                .and_then(Value::as_str)
                .unwrap_or("Apps")
                .to_owned();
            let url = item
                .get("url")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_owned();
            entries.push(CatalogEntryInput {
                ecosystem: ECOSYSTEM_GPUI,
                kind: KIND_APP,
                flags: CAT_FLAG_ACTIVE | CAT_FLAG_FEATURED,
                metric: 1,
                name,
                category: cat,
                path: url,
            });
        }
    }

    // 5. Live-verified best apps (`docs/upstream/{wgpu,zed-gpui}/best-apps.json`)
    for (rel_path, default_eco) in [
        ("docs/upstream/wgpu/best-apps.json", ECOSYSTEM_WGPU),
        ("docs/upstream/zed-gpui/best-apps.json", ECOSYSTEM_GPUI),
    ] {
        if let Ok(raw) = fs::read_to_string(root.join(rel_path))
            && let Ok(val) = serde_json::from_str::<Value>(&raw)
            && let Some(arr) = val.get("apps").and_then(Value::as_array)
        {
            for app in arr {
                let name = app
                    .get("full_name")
                    .and_then(Value::as_str)
                    .unwrap_or("app")
                    .to_owned();
                let stars = u32::try_from(
                    app.get("stargazers_count")
                        .and_then(Value::as_u64)
                        .unwrap_or(0),
                )
                .unwrap_or(u32::MAX);
                let eco = match app.get("ecosystem").and_then(Value::as_str) {
                    Some("wgpu") => ECOSYSTEM_WGPU,
                    Some("gpui-kit") => ECOSYSTEM_GPUI_KIT,
                    Some("nsh") => ECOSYSTEM_NSH,
                    _ => default_eco,
                };
                let cat = app
                    .get("category")
                    .and_then(Value::as_str)
                    .unwrap_or("Featured")
                    .to_owned();
                let url = app
                    .get("html_url")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .to_owned();
                entries.push(CatalogEntryInput {
                    ecosystem: eco,
                    kind: KIND_APP,
                    flags: CAT_FLAG_ACTIVE | CAT_FLAG_FEATURED | CAT_FLAG_ZEROCOPY_VERIFIED,
                    metric: stars,
                    name,
                    category: cat,
                    path: url,
                });
            }
        }
    }

    // 6. Disassembled NSH website demos (`examples/upstream/nsh/demos/*.tsx`)
    let mut nsh_demos = Vec::new();
    collect_files_with_ext(
        &root.join("examples/upstream/nsh/demos"),
        "tsx",
        &mut nsh_demos,
    );
    for p in nsh_demos {
        let name = p
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("demo")
            .to_owned();
        entries.push(CatalogEntryInput {
            ecosystem: ECOSYSTEM_NSH,
            kind: KIND_STORY,
            flags: CAT_FLAG_ACTIVE | CAT_FLAG_GPU_ACCELERATED,
            metric: u32::try_from(fs::metadata(&p).map_or(0, |m| m.len())).unwrap_or(u32::MAX),
            name,
            category: "nsh-demos".to_owned(),
            path: rel_str(root, &p),
        });
    }

    entries
}

/// Build raw zero-copy `AYC1` binary catalog wire buffer (zero JSON overhead over `bun:ffi`).
#[must_use]
pub fn build_unified_catalog_bin(root: &Path) -> Vec<u8> {
    let entries = collect_catalog_entries(root);
    encode_catalog(&entries)
}

/// Zero-copy `gpui` + `gpui-kit` theme/icon/story + `awesome-gpui` best-apps descriptor report.
pub fn run_gpui_kit_catalog(root: &Path) -> Result<Value, String> {
    let zc_bytes = build_unified_catalog_bin(root);
    let (hdr, recs, strtab) =
        parse_catalog(&zc_bytes).map_err(|e| format!("zerocopy catalog parse: {e}"))?;

    let mut themes = Vec::new();
    let mut featured_apps = Vec::new();
    let mut awesome_gpui_count = 0usize;
    let mut story_count = 0usize;

    for rec in recs {
        let name = record_str(strtab, rec.name_off.get(), rec.name_len.get())
            .map_err(|e| e.to_string())?;
        let cat = record_str(strtab, rec.category_off.get(), rec.category_len.get())
            .map_err(|e| e.to_string())?;
        match rec.kind {
            KIND_THEME => themes.push(name.to_owned()),
            KIND_STORY => story_count += 1,
            KIND_APP => {
                if rec.metric.get() > 1 {
                    featured_apps.push(json!({
                        "name": name,
                        "category": cat,
                        "stars": rec.metric.get(),
                        "ecosystem": rec.ecosystem,
                    }));
                } else {
                    awesome_gpui_count += 1;
                }
            }
            _ => {}
        }
    }

    let ui_icons_count = count_files_recursive(&root.join("crates/aui_ui/icons"));
    let radix_icons_count = count_files_recursive(&root.join("crates/aui_ui/icons/radix"));

    Ok(json!({
        "ok": !recs.is_empty() && !themes.is_empty(),
        "zerocopy_magic": std::str::from_utf8(&hdr.magic).unwrap_or("AYC1"),
        "zerocopy_header_bytes": size_of::<AuiCatalogHeader>(),
        "zerocopy_record_stride_bytes": size_of::<AuiCatalogRecord>(),
        "zerocopy_total_bytes": zc_bytes.len(),
        "bun_wyhash_checksum": format!("0x{:016x}", hdr.checksum.get()),
        "record_count": hdr.record_count.get(),
        "ecosystem_counts": {
            "wgpu": hdr.wgpu_count.get(),
            "gpui": hdr.gpui_count.get(),
            "gpui_kit": hdr.gpui_kit_count.get(),
            "nsh": hdr.nsh_count.get(),
        },
        "themes_count": themes.len(),
        "themes": themes,
        "ui_icons_count": ui_icons_count,
        "radix_icons_count": radix_icons_count,
        "stories_count": story_count,
        "awesome_gpui_projects": awesome_gpui_count,
        "featured_best_apps_count": featured_apps.len(),
        "featured_best_apps": featured_apps.into_iter().take(12).collect::<Vec<_>>(),
    }))
}

/// Zero-copy `nsh` multi-backend descriptor (`NSH1`) & Taffy 0.16 multi-idiom layout bridge.
pub fn run_nsh_bridge(root: &Path, idiom_arg: &str) -> Result<Value, String> {
    let backends = vec![
        NshBackendInput {
            backend_id: 0,
            idiom: NSH_IDIOM_EMBEDDED,
            max_surface_fps: 120,
            cap_flags: NSH_CAP_GPU_VIEWS
                | NSH_CAP_SHADER
                | NSH_CAP_TAFFY_LAYOUT
                | NSH_CAP_DOCK
                | NSH_CAP_TEXT_VIEW
                | NSH_CAP_EMBED_HOST
                | NSH_CAP_HOT_RELOAD,
            name: "gpui".to_owned(),
            crate_name: "nsh-platform-gpui".to_owned(),
        },
        NshBackendInput {
            backend_id: 1,
            idiom: NSH_IDIOM_TERMINAL,
            max_surface_fps: 60,
            cap_flags: NSH_CAP_TAFFY_LAYOUT
                | NSH_CAP_TEXT_VIEW
                | NSH_CAP_TERMINAL_CELLS
                | NSH_CAP_HOT_RELOAD,
            name: "tui".to_owned(),
            crate_name: "nsh-platform-tui".to_owned(),
        },
        NshBackendInput {
            backend_id: 2,
            idiom: NSH_IDIOM_BROWSER,
            max_surface_fps: 120,
            cap_flags: NSH_CAP_GPU_VIEWS
                | NSH_CAP_SHADER
                | NSH_CAP_TAFFY_LAYOUT
                | NSH_CAP_ACCESSIBILITY
                | NSH_CAP_HOT_RELOAD,
            name: "web".to_owned(),
            crate_name: "nsh-platform-web".to_owned(),
        },
        NshBackendInput {
            backend_id: 3,
            idiom: NSH_IDIOM_DESKTOP,
            max_surface_fps: 120,
            cap_flags: NSH_CAP_GPU_VIEWS
                | NSH_CAP_SHADER
                | NSH_CAP_TAFFY_LAYOUT
                | NSH_CAP_DOCK
                | NSH_CAP_TEXT_VIEW
                | NSH_CAP_ACCESSIBILITY
                | NSH_CAP_FILE_DROP
                | NSH_CAP_HOT_RELOAD,
            name: "linux".to_owned(),
            crate_name: "nsh-platform-linux".to_owned(),
        },
        NshBackendInput {
            backend_id: 4,
            idiom: NSH_IDIOM_DESKTOP,
            max_surface_fps: 120,
            cap_flags: NSH_CAP_GPU_VIEWS
                | NSH_CAP_SHADER
                | NSH_CAP_TAFFY_LAYOUT
                | NSH_CAP_DOCK
                | NSH_CAP_TEXT_VIEW
                | NSH_CAP_ACCESSIBILITY
                | NSH_CAP_FILE_DROP
                | NSH_CAP_HOT_RELOAD
                | NSH_CAP_EMBED_HOST,
            name: "macos".to_owned(),
            crate_name: "nsh-platform-macos".to_owned(),
        },
        NshBackendInput {
            backend_id: 5,
            idiom: NSH_IDIOM_DESKTOP,
            max_surface_fps: 120,
            cap_flags: NSH_CAP_GPU_VIEWS
                | NSH_CAP_SHADER
                | NSH_CAP_TAFFY_LAYOUT
                | NSH_CAP_DOCK
                | NSH_CAP_TEXT_VIEW
                | NSH_CAP_ACCESSIBILITY
                | NSH_CAP_FILE_DROP
                | NSH_CAP_HOT_RELOAD,
            name: "windows".to_owned(),
            crate_name: "nsh-platform-windows".to_owned(),
        },
        NshBackendInput {
            backend_id: 6,
            idiom: NSH_IDIOM_PHONE,
            max_surface_fps: 120,
            cap_flags: NSH_CAP_GPU_VIEWS
                | NSH_CAP_SHADER
                | NSH_CAP_TAFFY_LAYOUT
                | NSH_CAP_TEXT_VIEW
                | NSH_CAP_ACCESSIBILITY
                | NSH_CAP_EMBED_HOST,
            name: "ios".to_owned(),
            crate_name: "nsh-platform-ios".to_owned(),
        },
        NshBackendInput {
            backend_id: 7,
            idiom: NSH_IDIOM_PHONE,
            max_surface_fps: 120,
            cap_flags: NSH_CAP_GPU_VIEWS
                | NSH_CAP_TAFFY_LAYOUT
                | NSH_CAP_TEXT_VIEW
                | NSH_CAP_ACCESSIBILITY
                | NSH_CAP_EMBED_HOST,
            name: "android".to_owned(),
            crate_name: "nsh-platform-android".to_owned(),
        },
    ];

    let zc_bytes = encode_nsh_backends(&backends);
    let (hdr, recs, strtab) =
        parse_nsh_backends(&zc_bytes).map_err(|e| format!("NSH1 zerocopy verify: {e}"))?;

    let (viewport_w, viewport_h, direction_row, sidebar_w, gap) =
        match idiom_arg.trim().to_ascii_lowercase().as_str() {
            "terminal" | "tui" => (120.0_f32, 40.0_f32, true, 28.0_f32, 1.0_f32),
            "browser" | "web" => (1440.0_f32, 900.0_f32, true, 260.0_f32, 12.0_f32),
            "phone" | "mobile" => (390.0_f32, 844.0_f32, false, 390.0_f32, 8.0_f32),
            _ => (1280.0_f32, 720.0_f32, true, 240.0_f32, 12.0_f32),
        };

    let layout_spec = LayoutBoxSpec {
        id: 1,
        direction_row,
        width_px: Some(viewport_w),
        height_px: Some(viewport_h),
        gap_px: gap,
        padding_px: gap,
        children: vec![
            LayoutBoxSpec {
                id: 2,
                direction_row: false,
                width_px: Some(sidebar_w),
                height_px: Some(if direction_row {
                    viewport_h - gap * 2.0
                } else {
                    56.0
                }),
                gap_px: 0.0,
                padding_px: 0.0,
                children: vec![],
            },
            LayoutBoxSpec {
                id: 3,
                direction_row: false,
                width_px: Some(if direction_row {
                    (viewport_w - sidebar_w - gap * 3.0).max(60.0)
                } else {
                    viewport_w - gap * 2.0
                }),
                height_px: Some(if direction_row {
                    viewport_h - gap * 2.0
                } else {
                    (viewport_h - 56.0 - gap * 3.0).max(60.0)
                }),
                gap_px: 0.0,
                padding_px: 0.0,
                children: vec![],
            },
        ],
    };
    let solved = solve_flexbox_layout(&layout_spec, viewport_w, viewport_h)
        .map_err(|e| format!("nsh taffy layout: {e}"))?;

    let mut backend_list = Vec::with_capacity(recs.len());
    for rec in recs {
        let name = record_str(strtab, rec.name_off.get(), rec.name_len.get())
            .map_err(|e| e.to_string())?;
        let crate_name = record_str(strtab, rec.crate_off.get(), rec.crate_len.get())
            .map_err(|e| e.to_string())?;
        backend_list.push(json!({
            "id": rec.backend_id,
            "name": name,
            "crate": crate_name,
            "idiom": rec.idiom,
            "max_surface_fps": rec.max_surface_fps.get(),
            "cap_flags": format!("0x{:08x}", rec.cap_flags.get()),
            "descriptor_hash": format!("0x{:016x}", rec.descriptor_hash.get()),
        }));
    }

    let nsh_demos_count = count_files_recursive(&root.join("examples/upstream/nsh/demos"));
    let nsh_examples_count = count_files_recursive(&root.join("examples/upstream/nsh"));
    let nsh_docs_count = count_files_recursive(&root.join("docs/upstream/nsh"));

    Ok(json!({
        "ok": true,
        "zerocopy_magic": std::str::from_utf8(&hdr.magic).unwrap_or("NSH1"),
        "zerocopy_header_bytes": size_of::<AuiCatalogHeader>(),
        "zerocopy_record_stride_bytes": size_of::<AuiNshBackendRecord>(),
        "zerocopy_total_bytes": zc_bytes.len(),
        "bun_wyhash_checksum": format!("0x{:016x}", hdr.checksum.get()),
        "idiom": if idiom_arg.trim().is_empty() { "desktop" } else { idiom_arg.trim() },
        "backend_count": backend_list.len(),
        "backends": backend_list,
        "taffy_layout_boxes": solved.len(),
        "taffy_surface_rects": solved.iter().map(|b| json!({
            "id": b.id, "x": b.rect.x, "y": b.rect.y, "w": b.rect.width, "h": b.rect.height
        })).collect::<Vec<_>>(),
        "disassembled_nsh": {
            "demos": nsh_demos_count,
            "examples": nsh_examples_count,
            "docs": nsh_docs_count,
        },
    }))
}
