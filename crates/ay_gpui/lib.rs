//! Flat `cdylib` plugin (`libay_gpui`) wiring REAL in-tree Zed `gpui` + `gpui_platform` +
//! `aui_rune_gpui` + `rune-motion` + in-tree `wgpu 30.0.2` + in-tree `naga 30.0.2` (5 shader backends)
//! + in-tree `winit 0.30.13` + `gpui-pre-windows` hybrid GPU↔CPU failover!

#![allow(unsafe_code)]

pub mod hybrid;

use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};

use aui_rune_gpui::{RUNE_GPUI_QUAD_WGSL, RuneGpuiEngine};
use aui_wgsl::{cross_compile_wgsl, validate_and_reflect_wgsl};
use ay_plugin_abi::{cap, export_ay_plugin, status};
use gpui::AppContext;
use gpui_shared_string::SharedString;
use winit::dpi::{LogicalSize, PhysicalSize};
use winit::event_loop::ControlFlow;
use winit::window::{Theme, WindowAttributes, WindowLevel};

fn run_real_gpui_headless_probe() -> bool {
    let executed = Arc::new(AtomicBool::new(false));
    let flag = Arc::clone(&executed);
    gpui_platform::headless().run(move |cx| {
        let entity = cx.new(|_| SharedString::from("ay-gpui-live-entity"));
        let val = entity.read(cx).clone();
        if val.as_str() == "ay-gpui-live-entity" {
            flag.store(true, Ordering::SeqCst);
        }
        cx.spawn(async move |cx| {
            let _ = cx.update(|cx| cx.quit());
        })
        .detach();
    });
    executed.load(Ordering::SeqCst)
}

fn probe_in_tree_wgpu() -> serde_json::Value {
    let enabled_backends = wgpu::Instance::enabled_backend_features();
    let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle_from_env());
    let adapters = pollster::block_on(instance.enumerate_adapters(wgpu::Backends::all()));
    let adapter_reports: Vec<serde_json::Value> = adapters
        .iter()
        .map(|adapter| {
            let info = adapter.get_info();
            let limits = adapter.limits();
            serde_json::json!({
                "name": info.name,
                "vendor": format!("0x{:04x}", info.vendor),
                "device": format!("0x{:04x}", info.device),
                "device_type": format!("{:?}", info.device_type),
                "backend": format!("{:?}", info.backend),
                "driver": info.driver,
                "driver_info": info.driver_info,
                "max_texture_dimension_2d": limits.max_texture_dimension_2d,
                "max_compute_workgroup_size_x": limits.max_compute_workgroup_size_x,
                "max_bind_groups": limits.max_bind_groups,
            })
        })
        .collect();

    serde_json::json!({
        "ok": true,
        "wgpu_version": "30.0.2 (in-tree)",
        "enabled_backend_features": format!("{enabled_backends:?}"),
        "adapter_count": adapter_reports.len(),
        "adapters": adapter_reports,
    })
}

fn probe_in_tree_winit() -> serde_json::Value {
    let attrs = WindowAttributes::default()
        .with_title("ay-native-winit-window")
        .with_inner_size(LogicalSize::new(1280.0_f64, 720.0_f64))
        .with_resizable(true)
        .with_transparent(false)
        .with_window_level(WindowLevel::Normal)
        .with_theme(Some(Theme::Dark));

    let logical = LogicalSize::new(1280.0_f64, 720.0_f64);
    let physical_2x: PhysicalSize<u32> = logical.to_physical(2.0);
    let flow = ControlFlow::Wait;

    serde_json::json!({
        "ok": true,
        "winit_version": "0.30.13 (in-tree)",
        "window_title": attrs.title,
        "resizable": attrs.resizable,
        "control_flow": format!("{flow:?}"),
        "logical_1x": [logical.width, logical.height],
        "physical_2x": [physical_2x.width, physical_2x.height],
        "platform_backends": {
            "wayland": cfg!(target_os = "linux"),
            "x11": cfg!(target_os = "linux"),
            "windows": cfg!(target_os = "windows"),
            "macos": cfg!(target_os = "macos"),
            "rwh_06": true,
        },
    })
}

fn handle(cmd: &str, payload: &[u8]) -> Result<Vec<u8>, (i32, String)> {
    match cmd {
        "info" | "probe" => {
            let gpui_headless_ok = run_real_gpui_headless_probe();
            let wgsl = validate_and_reflect_wgsl(RUNE_GPUI_QUAD_WGSL)
                .map_err(|e| (status::ERR_RUNTIME, format!("WGSL reflection failed: {e}")))?;
            let wgpu_report = probe_in_tree_wgpu();
            let winit_report = probe_in_tree_winit();
            let mut engine = RuneGpuiEngine::new();
            engine
                .register_element("dock", 640.0, 56.0, 0.9)
                .map_err(|e| (status::ERR_RUNTIME, format!("taffy register failed: {e}")))?;
            engine
                .register_element("viewport", 1280.0, 720.0, 1.0)
                .map_err(|e| (status::ERR_RUNTIME, format!("taffy register failed: {e}")))?;
            let _ = engine.animate_opacity("dock", 1.0);
            let instances = engine
                .frame_instances(0.016, 12.0)
                .map_err(|e| (status::ERR_RUNTIME, format!("taffy layout failed: {e}")))?;
            serde_json::to_vec(&serde_json::json!({
                "ok": gpui_headless_ok,
                "plugin": "gpui",
                "gpui_headless_entity_verified": gpui_headless_ok,
                "hybrid_backend": hybrid::current_backend().label(),
                "hybrid_switches": hybrid::switch_count(),
                "wgsl_fingerprint": format!("0x{:x}", wgsl.fingerprint),
                "wgsl_entry_points": wgsl.entry_points.len(),
                "instances_generated": instances.len(),
                "instance_stride_bytes": size_of::<aui_rune_gpui::GpuiRuneInstance>(),
                "wgpu_adapters": wgpu_report["adapter_count"],
                "winit_version": winit_report["winit_version"],
                "commands": ["info", "probe", "wgpu-info", "naga-compile", "winit-probe", "hybrid", "layout"],
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        "wgpu-info" => serde_json::to_vec(&probe_in_tree_wgpu())
            .map_err(|e| (status::ERR_RUNTIME, e.to_string())),
        "winit-probe" => serde_json::to_vec(&probe_in_tree_winit())
            .map_err(|e| (status::ERR_RUNTIME, e.to_string())),
        "naga-compile" => {
            let src = std::str::from_utf8(payload)
                .map_err(|e| (status::ERR_INVALID_ARG, format!("invalid UTF-8 WGSL: {e}")))?;
            let effective = if src.trim().is_empty() {
                RUNE_GPUI_QUAD_WGSL
            } else {
                src
            };
            let compiled = cross_compile_wgsl(effective)
                .map_err(|e| (status::ERR_RUNTIME, format!("naga cross-compile failed: {e}")))?;
            serde_json::to_vec(&serde_json::json!({
                "ok": true,
                "naga_version": "30.0.2 (in-tree)",
                "fingerprint": format!("0x{:x}", compiled.reflection.fingerprint),
                "entry_points": compiled.reflection.entry_points,
                "bindings": compiled.reflection.bindings,
                "spirv_magic": format!("0x{:08x}", compiled.spirv_magic),
                "spirv_words": compiled.spirv_words,
                "spirv_bytes": compiled.spirv_bytes,
                "msl_bytes": compiled.msl.len(),
                "hlsl_bytes": compiled.hlsl.len(),
                "glsl_bytes": compiled.glsl_first_entry.len(),
                "wgsl_bytes": compiled.reflection.normalized_wgsl.len(),
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        "hybrid" => {
            let sample: hybrid::HybridSample = if payload.is_empty() {
                hybrid::HybridSample {
                    gpu_percent: 98.0,
                    vram_percent: 95.0,
                    frame_ms: 42.0,
                    device_lost: false,
                }
            } else {
                serde_json::from_slice(payload)
                    .map_err(|e| (status::ERR_INVALID_ARG, format!("invalid JSON sample: {e}")))?
            };
            let (backend, switched) = hybrid::evaluate(sample);
            serde_json::to_vec(&serde_json::json!({
                "ok": true,
                "backend": backend.label(),
                "switched": switched,
                "switch_count": hybrid::switch_count(),
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        "layout" => {
            let count = std::str::from_utf8(payload)
                .ok()
                .and_then(|s| s.trim().parse::<usize>().ok())
                .unwrap_or(4)
                .clamp(1, 256);
            let mut engine = RuneGpuiEngine::new();
            for i in 0..count {
                engine
                    .register_element(format!("card-{i}"), 240.0, 120.0, 0.85)
                    .map_err(|e| (status::ERR_RUNTIME, e.to_string()))?;
            }
            let instances = engine
                .frame_instances(0.033, 8.0)
                .map_err(|e| (status::ERR_RUNTIME, e.to_string()))?;
            serde_json::to_vec(&serde_json::json!({
                "ok": true,
                "elements": count,
                "instances": instances.len(),
                "bytes": instances.len() * size_of::<aui_rune_gpui::GpuiRuneInstance>(),
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        other => Err((
            status::ERR_UNKNOWN_CMD,
            format!(
                "unknown gpui command `{other}` (expected: info, probe, wgpu-info, naga-compile, winit-probe, hybrid, layout)"
            ),
        )),
    }
}

export_ay_plugin!(
    name: "gpui",
    version: env!("CARGO_PKG_VERSION"),
    caps: cap::UI_GPUI | cap::HYBRID_GPU_CPU,
    handler: handle
);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn runs_real_gpui_headless_wgpu_naga_winit_and_hybrid_failover() {
        assert!(run_real_gpui_headless_probe());

        let wgpu_info = probe_in_tree_wgpu();
        assert_eq!(wgpu_info["ok"], true);

        let winit_info = probe_in_tree_winit();
        assert_eq!(winit_info["ok"], true);
        assert_eq!(winit_info["physical_2x"], serde_json::json!([2560, 1440]));

        let compiled = cross_compile_wgsl(RUNE_GPUI_QUAD_WGSL).expect("naga 5-target compile");
        assert_eq!(compiled.spirv_magic, 0x0723_0203);
        assert!(compiled.msl.contains("metal_stdlib"));
        assert!(compiled.hlsl.contains("vs_main"));
        assert!(compiled.glsl_first_entry.contains("#version 450"));

        hybrid::set_mode(hybrid::RendererMode::Auto);
        let (b1, _) = hybrid::evaluate(hybrid::HybridSample {
            gpu_percent: 98.0,
            vram_percent: 96.0,
            frame_ms: 40.0,
            device_lost: false,
        });
        assert_eq!(b1, hybrid::RendererBackend::Cpu);
    }
}
