//! Real `naga 30.0.2` WGSL frontend, full validator, binding/entrypoint reflector, and emitter.
//! Zero regex hacks. Zero WebGL/GLSL fallback.

#![forbid(unsafe_code)]

use aui_core::{AuiPreset, AuiTheme, wyhash64};
use naga::ShaderStage;
use naga::back::glsl as naga_glsl_back;
use naga::back::hlsl as naga_hlsl_back;
use naga::back::msl as naga_msl_back;
use naga::back::spv as naga_spv_back;
use naga::back::wgsl as naga_wgsl_back;
use naga::front::wgsl as naga_wgsl_front;
use naga::valid::{Capabilities, ValidationFlags, Validator};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WgslStage {
    Vertex,
    Fragment,
    Compute,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WgslEntryPoint {
    pub stage: WgslStage,
    pub name: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct WgslBinding {
    pub group: u32,
    pub binding: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WgslReflection {
    pub entry_points: Vec<WgslEntryPoint>,
    pub bindings: Vec<WgslBinding>,
    pub fingerprint: u64,
    pub normalized_wgsl: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WgslCrossCompile {
    pub reflection: WgslReflection,
    pub spirv_magic: u32,
    pub spirv_words: usize,
    pub spirv_bytes: usize,
    pub msl: String,
    pub hlsl: String,
    pub glsl_first_entry: String,
}

#[derive(Debug, Error)]
pub enum WgslNagaError {
    #[error("WGSL source is empty")]
    Empty,
    #[error("naga WGSL parse error: {0}")]
    Parse(String),
    #[error("naga WGSL validation error: {0}")]
    Validate(String),
    #[error("WGSL module has zero shader entrypoints")]
    NoEntryPoints,
    #[error("naga WGSL emit error: {0}")]
    Emit(String),
}

/// Parse, validate (`ValidationFlags::all()`), reflect, and emit canonical WGSL via real `naga 30.0.2`.
pub fn validate_and_reflect_wgsl(source: &str) -> Result<WgslReflection, WgslNagaError> {
    if source.trim().is_empty() {
        return Err(WgslNagaError::Empty);
    }
    let module = naga_wgsl_front::parse_str(source)
        .map_err(|err| WgslNagaError::Parse(err.emit_to_string(source)))?;

    let mut validator = Validator::new(ValidationFlags::all(), Capabilities::all());
    let info = validator
        .validate(&module)
        .map_err(|err| WgslNagaError::Validate(err.emit_to_string(source)))?;

    let mut entry_points = Vec::with_capacity(module.entry_points.len());
    for ep in &module.entry_points {
        let stage = match ep.stage {
            ShaderStage::Vertex => WgslStage::Vertex,
            ShaderStage::Fragment => WgslStage::Fragment,
            _ => WgslStage::Compute,
        };
        entry_points.push(WgslEntryPoint {
            stage,
            name: ep.name.clone(),
        });
    }
    if entry_points.is_empty() {
        return Err(WgslNagaError::NoEntryPoints);
    }

    let mut bindings = Vec::new();
    for (_, gv) in module.global_variables.iter() {
        if let Some(ref rb) = gv.binding {
            bindings.push(WgslBinding {
                group: rb.group,
                binding: rb.binding,
            });
        }
    }
    bindings.sort_by_key(|b| (b.group, b.binding));

    let normalized_wgsl =
        naga_wgsl_back::write_string(&module, &info, naga_wgsl_back::WriterFlags::empty())
            .map_err(|err| WgslNagaError::Emit(err.to_string()))?;

    let mut fingerprint = wyhash64(normalized_wgsl.as_bytes(), 0x4E41_4741);
    if fingerprint == 0 {
        fingerprint = 1;
    }

    Ok(WgslReflection {
        entry_points,
        bindings,
        fingerprint,
        normalized_wgsl,
    })
}

/// Cross-compile validated WGSL via in-tree `naga 30.0.2` to ALL 5 GPU targets:
/// canonical WGSL, SPIR-V (Vulkan), MSL (Metal), HLSL (DirectX 12), and GLSL 450 (OpenGL/Vulkan).
pub fn cross_compile_wgsl(source: &str) -> Result<WgslCrossCompile, WgslNagaError> {
    if source.trim().is_empty() {
        return Err(WgslNagaError::Empty);
    }
    let module = naga_wgsl_front::parse_str(source)
        .map_err(|err| WgslNagaError::Parse(err.emit_to_string(source)))?;
    let mut validator = Validator::new(ValidationFlags::all(), Capabilities::all());
    let info = validator
        .validate(&module)
        .map_err(|err| WgslNagaError::Validate(err.emit_to_string(source)))?;

    let reflection = validate_and_reflect_wgsl(source)?;

    let spirv = naga_spv_back::write_vec(&module, &info, &naga_spv_back::Options::default(), None)
        .map_err(|err| WgslNagaError::Emit(format!("SPIR-V: {err}")))?;
    let spirv_magic = spirv.first().copied().unwrap_or(0);

    let (msl, _) = naga_msl_back::write_string(
        &module,
        &info,
        &naga_msl_back::Options::default(),
        &naga_msl_back::PipelineOptions::default(),
    )
    .map_err(|err| WgslNagaError::Emit(format!("MSL: {err}")))?;

    let mut hlsl = String::new();
    let hlsl_opts = naga_hlsl_back::Options::default();
    let hlsl_pipe = naga_hlsl_back::PipelineOptions::default();
    let mut hlsl_writer = naga_hlsl_back::Writer::new(&mut hlsl, &hlsl_opts, &hlsl_pipe);
    hlsl_writer
        .write(&module, &info, None)
        .map_err(|err| WgslNagaError::Emit(format!("HLSL: {err}")))?;

    let first_ep = module
        .entry_points
        .first()
        .ok_or(WgslNagaError::NoEntryPoints)?;
    let mut glsl_first_entry = String::new();
    let glsl_opts = naga_glsl_back::Options {
        version: naga_glsl_back::Version::Desktop(450),
        ..naga_glsl_back::Options::default()
    };
    let glsl_pipe = naga_glsl_back::PipelineOptions {
        shader_stage: first_ep.stage,
        entry_point: first_ep.name.clone(),
        multiview: None,
    };
    let mut glsl_writer = naga_glsl_back::Writer::new(
        &mut glsl_first_entry,
        &module,
        &info,
        &glsl_opts,
        &glsl_pipe,
        naga::proc::BoundsCheckPolicies::default(),
    )
    .map_err(|err| WgslNagaError::Emit(format!("GLSL init: {err}")))?;
    glsl_writer
        .write()
        .map_err(|err| WgslNagaError::Emit(format!("GLSL emit: {err}")))?;

    Ok(WgslCrossCompile {
        reflection,
        spirv_magic,
        spirv_words: spirv.len(),
        spirv_bytes: spirv.len() * size_of::<u32>(),
        msl,
        hlsl,
        glsl_first_entry,
    })
}

/// Emit a real Naga-validated WebGPU WGSL surface shader bound to the 160-byte `AuiThemeUniforms`.
#[must_use]
pub fn default_theme_surface_wgsl(preset: AuiPreset) -> String {
    let theme = AuiTheme::resolve(preset);
    let mix_factor = if theme.is_dark { "0.35" } else { "0.15" };
    format!(
        r#"struct AuiThemeUniforms {{
    canvas: vec4<f32>,
    surface: vec4<f32>,
    elevated: vec4<f32>,
    border: vec4<f32>,
    foreground: vec4<f32>,
    muted: vec4<f32>,
    accent: vec4<f32>,
    danger: vec4<f32>,
    warning: vec4<f32>,
    success: vec4<f32>,
}}

@group(0) @binding(0) var<uniform> theme: AuiThemeUniforms;

struct VsOut {{
    @builtin(position) pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
}}

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {{
    var verts = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -3.0),
        vec2<f32>(3.0, 1.0),
        vec2<f32>(-1.0, 1.0),
    );
    let p = verts[vid];
    var out: VsOut;
    out.pos = vec4<f32>(p, 0.0, 1.0);
    out.uv = p * 0.5 + vec2<f32>(0.5, 0.5);
    return out;
}}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {{
    let base = mix(theme.canvas, theme.surface, {mix_factor});
    let glow = smoothstep(0.75, 1.0, in.uv.y) * 0.08;
    return vec4<f32>(mix(base.rgb, theme.accent.rgb, glow), 1.0);
}}
"#
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn real_naga_validates_reflects_and_rejects_broken_or_glsl_shaders() {
        let src = default_theme_surface_wgsl(AuiPreset::AstryxDark);
        let refl = validate_and_reflect_wgsl(&src).expect("naga valid");
        assert_eq!(refl.entry_points.len(), 2);
        assert_eq!(
            refl.bindings,
            vec![WgslBinding {
                group: 0,
                binding: 0
            }]
        );
        assert_ne!(refl.fingerprint, 0);

        // Real Naga catches type errors AND legacy GLSL
        assert!(validate_and_reflect_wgsl("void main() { gl_FragColor = vec4(1.0); }").is_err());
        assert!(
            validate_and_reflect_wgsl(
                "@fragment fn fs() -> @location(0) vec4<f32> { return 123u; }"
            )
            .is_err()
        );

        // Multi-backend cross-compilation: SPIR-V + MSL + HLSL + GLSL 450
        let compiled = cross_compile_wgsl(&src).expect("naga 5-backend cross-compile");
        assert_eq!(compiled.spirv_magic, 0x0723_0203);
        assert!(compiled.spirv_words > 20);
        assert!(compiled.msl.contains("metal_stdlib"));
        assert!(compiled.hlsl.contains("vs_main"));
        assert!(compiled.glsl_first_entry.contains("#version 450"));
    }
}
