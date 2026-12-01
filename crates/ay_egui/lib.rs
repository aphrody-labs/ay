//! Flat dynamic `cdylib` plugin (`libay_egui`) over in-tree disassembled `crates/egui` + `aui_craft`.

#![allow(unsafe_code)]

use aui_wgsl::validate_and_reflect_wgsl;
use ay_plugin_abi::{cap, export_ay_plugin, status};
use egui::{Context, RawInput, Rect, pos2};

fn run_headless_egui_frame(title: &str) -> (usize, usize) {
    let ctx = Context::default();
    let raw_input = RawInput {
        screen_rect: Some(Rect::from_min_max(pos2(0.0, 0.0), pos2(1280.0, 720.0))),
        ..RawInput::default()
    };
    let mut output = ctx.run_ui(raw_input, |ui| {
        egui::CentralPanel::default().show(ui, |ui| {
            ui.heading(title);
            ui.label("Craft + in-tree egui dynamic plugin");
            let _ = ui.button("Compile WGSL");
        });
    });
    output.textures_delta.clear();
    let meshes = ctx.tessellate(output.shapes, output.pixels_per_point);
    let mut vertices = 0usize;
    let mut indices = 0usize;
    for clipped in &meshes {
        if let egui::epaint::Primitive::Mesh(mesh) = &clipped.primitive {
            vertices += mesh.vertices.len();
            indices += mesh.indices.len();
        }
    }
    (vertices, indices)
}

fn handle(cmd: &str, payload: &[u8]) -> Result<Vec<u8>, (i32, String)> {
    match cmd {
        "info" => serde_json::to_vec(&serde_json::json!({
            "ok": true,
            "plugin": "egui",
            "commands": ["info", "frame", "validate-wgsl"],
        }))
        .map_err(|e| (status::ERR_RUNTIME, e.to_string())),
        "frame" => {
            let title = std::str::from_utf8(payload)
                .ok()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("Craft Studio");
            let (vertices, indices) = run_headless_egui_frame(title);
            serde_json::to_vec(&serde_json::json!({
                "ok": true,
                "title": title,
                "vertices": vertices,
                "indices": indices,
                "triangles": indices / 3,
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        "validate-wgsl" => {
            let src = std::str::from_utf8(payload)
                .map_err(|e| (status::ERR_INVALID_ARG, format!("invalid UTF-8 WGSL: {e}")))?;
            let refl = validate_and_reflect_wgsl(src)
                .map_err(|e| (status::ERR_RUNTIME, format!("Naga rejected WGSL: {e}")))?;
            serde_json::to_vec(&serde_json::json!({
                "ok": true,
                "fingerprint": format!("0x{:x}", refl.fingerprint),
                "entry_points": refl.entry_points,
                "bindings": refl.bindings,
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        other => Err((
            status::ERR_UNKNOWN_CMD,
            format!("unknown egui command `{other}` (expected: info, frame, validate-wgsl)"),
        )),
    }
}

export_ay_plugin!(
    name: "egui",
    version: env!("CARGO_PKG_VERSION"),
    caps: cap::UI_EGUI,
    handler: handle
);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tessellates_in_tree_egui_frame() {
        let (verts, idx) = run_headless_egui_frame("Craft");
        assert!(verts > 0);
        assert!(idx > 0);
    }
}
