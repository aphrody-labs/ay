//! Cross-platform Hybrid GPU↔CPU Failover Policy ported directly from
//! `gelenmedya/gpui-pre-windows/src/hybrid.rs` (`crates/gpui_windows/src/hybrid_upstream.rs`).
//!
//! Runs hardware GPU (`wgpu` DX12 / Vulkan / Metal / WebGPU) by default and swaps seamlessly to
//! software CPU rasterization (`vello_cpu` / WARP / Lavapipe) under VRAM/GPU saturation or TDR.

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU8, AtomicU32, Ordering};

#[derive(Copy, Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[repr(u8)]
pub enum RendererBackend {
    Gpu = 1,
    Cpu = 2,
}

impl RendererBackend {
    fn from_u8(v: u8) -> Self {
        match v {
            2 => Self::Cpu,
            _ => Self::Gpu,
        }
    }

    pub const fn label(self) -> &'static str {
        match self {
            Self::Gpu => "GPU",
            Self::Cpu => "CPU",
        }
    }
}

#[derive(Copy, Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[repr(u8)]
pub enum RendererMode {
    Auto = 0,
    Gpu = 1,
    Cpu = 2,
}

impl RendererMode {
    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "auto" => Some(Self::Auto),
            "gpu" | "hardware" | "hw" => Some(Self::Gpu),
            "cpu" | "warp" | "software" | "sw" => Some(Self::Cpu),
            _ => None,
        }
    }
}

#[derive(Copy, Clone, Debug, Serialize, Deserialize)]
pub struct HybridSample {
    pub gpu_percent: f32,
    pub vram_percent: f32,
    pub frame_ms: f32,
    #[serde(default)]
    pub device_lost: bool,
}

static CURRENT_BACKEND: AtomicU8 = AtomicU8::new(RendererBackend::Gpu as u8);
static MODE: AtomicU8 = AtomicU8::new(RendererMode::Auto as u8);
static SWITCH_COUNT: AtomicU32 = AtomicU32::new(0);

pub fn current_backend() -> RendererBackend {
    RendererBackend::from_u8(CURRENT_BACKEND.load(Ordering::Relaxed))
}

pub fn switch_count() -> u32 {
    SWITCH_COUNT.load(Ordering::Relaxed)
}

pub fn set_mode(mode: RendererMode) {
    MODE.store(mode as u8, Ordering::Relaxed);
    match mode {
        RendererMode::Gpu => CURRENT_BACKEND.store(RendererBackend::Gpu as u8, Ordering::Relaxed),
        RendererMode::Cpu => CURRENT_BACKEND.store(RendererBackend::Cpu as u8, Ordering::Relaxed),
        RendererMode::Auto => {}
    }
}

/// Evaluate one telemetry sample using `gpui-pre-windows` hysteresis thresholds:
/// - Immediate GPU -> CPU on `device_lost`, `vram_percent >= 92.0`, or `gpu_percent >= 95.0 && frame_ms >= 33.3`
/// - Recover CPU -> GPU when `vram_percent <= 78.0 && gpu_percent <= 70.0 && frame_ms < 20.0`
pub fn evaluate(sample: HybridSample) -> (RendererBackend, bool) {
    let cur = current_backend();
    let mode = MODE.load(Ordering::Relaxed);
    if mode == RendererMode::Gpu as u8 {
        return (RendererBackend::Gpu, false);
    }
    if mode == RendererMode::Cpu as u8 {
        return (RendererBackend::Cpu, false);
    }
    let next = match cur {
        RendererBackend::Gpu => {
            if sample.device_lost
                || sample.vram_percent >= 92.0
                || (sample.gpu_percent >= 95.0 && sample.frame_ms >= 33.3)
            {
                RendererBackend::Cpu
            } else {
                RendererBackend::Gpu
            }
        }
        RendererBackend::Cpu => {
            if !sample.device_lost
                && sample.vram_percent <= 78.0
                && sample.gpu_percent <= 70.0
                && sample.frame_ms < 20.0
            {
                RendererBackend::Gpu
            } else {
                RendererBackend::Cpu
            }
        }
    };
    if next != cur {
        CURRENT_BACKEND.store(next as u8, Ordering::Relaxed);
        SWITCH_COUNT.fetch_add(1, Ordering::Relaxed);
        (next, true)
    } else {
        (cur, false)
    }
}
