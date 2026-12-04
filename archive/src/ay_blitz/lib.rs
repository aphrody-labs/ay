//! Flat `cdylib` plugin (`libay_blitz`) over in-tree `blitz-dom`, `blitz-html`, `blitz-paint`
//! + Kitesurf-patched `stylo`, `taffy`, `parley`, `anyrender`, and `anyrender_vello_cpu`.
//!
//! Supports both CSS/DOM layout inspection (`parse`) AND real headless RGBA framebuffer
//! rasterization (`paint`) via `blitz_paint::paint_scene` + `VelloCpuImageRenderer`!

#![allow(unsafe_code)]

use anyrender::ImageRenderer;
use anyrender_vello_cpu::VelloCpuImageRenderer;
use ay_plugin_abi::{cap, export_ay_plugin, status};
use blitz_dom::DocumentConfig;
use blitz_html::HtmlDocument;
use blitz_traits::shell::{ColorScheme, Viewport};

fn parse_and_layout(html: &str) -> serde_json::Value {
    let config = DocumentConfig {
        viewport: Some(Viewport::new(1280, 720, 1.0, ColorScheme::Dark)),
        ..DocumentConfig::default()
    };
    let mut doc = HtmlDocument::from_html(html, config);
    doc.resolve(0.0);

    let mut boxes = Vec::new();
    let root_id = doc.root_element().id;
    let mut stack = vec![root_id];
    while let Some(id) = stack.pop() {
        if let Some(node) = doc.get_node(id) {
            if let Some(el) = node.element_data() {
                let layout = node.final_layout();
                boxes.push(serde_json::json!({
                    "id": format!("{id:?}"),
                    "tag": &*el.name.local,
                    "x": layout.location.x,
                    "y": layout.location.y,
                    "width": layout.size.width,
                    "height": layout.size.height,
                    "text": node.text_content().trim(),
                }));
            }
            for &child in node.children.iter().rev() {
                stack.push(child);
            }
        }
    }

    serde_json::json!({
        "ok": true,
        "engine": "blitz-dom + Kitesurf(stylo 26p + taffy 17p + parley 15p)",
        "elements": boxes.len(),
        "layout": boxes,
    })
}

fn paint_rgba(html: &str, width: u32, height: u32) -> serde_json::Value {
    let config = DocumentConfig {
        viewport: Some(Viewport::new(width, height, 1.0, ColorScheme::Dark)),
        ..DocumentConfig::default()
    };
    let mut doc = HtmlDocument::from_html(html, config);
    doc.resolve(0.0);

    let mut renderer = VelloCpuImageRenderer::new(width, height);
    let mut rgba = Vec::new();
    renderer.render_to_vec(
        |scene| {
            blitz_paint::paint_scene(scene, &mut doc, 1.0, width, height, 0, 0);
        },
        &mut rgba,
    );

    let non_zero_pixels = rgba
        .as_chunks::<4>()
        .0
        .iter()
        .filter(|px| px.iter().any(|&c| c != 0))
        .count();
    let wyhash = bun_wyhash::hash(&rgba);

    serde_json::json!({
        "ok": true,
        "renderer": "anyrender_vello_cpu (Kitesurf patched)",
        "width": width,
        "height": height,
        "rgba_bytes": rgba.len(),
        "non_zero_pixels": non_zero_pixels,
        "wyhash": format!("0x{wyhash:016x}"),
    })
}

const BROWSER_CSS: &str =
    include_str!("../../examples/upstream/blitz/apps/browser/assets/browser.css");
const README_CSS: &str =
    include_str!("../../examples/upstream/blitz/apps/readme/assets/github-markdown.css");

fn handle(cmd: &str, payload: &[u8]) -> Result<Vec<u8>, (i32, String)> {
    let html = std::str::from_utf8(payload)
        .map_err(|e| (status::ERR_INVALID_ARG, format!("invalid UTF-8 HTML: {e}")))?;
    let default_html = "<body style='margin:0;background:#111827'><div style='width:240px;height:80px;background:#3b82f6;color:#fff'>Blitz</div></body>";
    let effective = if html.trim().is_empty() {
        default_html
    } else {
        html
    };

    match cmd {
        "info" => serde_json::to_vec(&serde_json::json!({
            "ok": true,
            "plugin": "blitz",
            "version": env!("CARGO_PKG_VERSION"),
            "kitesurf_patched": true,
            "gpui_surface_ready": true,
            "migrated_apps": ["browser", "readme"],
            "commands": ["info", "parse", "paint", "browser-shell", "readme-render"],
        }))
        .map_err(|e| (status::ERR_RUNTIME, e.to_string())),
        "parse" => serde_json::to_vec(&parse_and_layout(effective))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string())),
        "paint" => serde_json::to_vec(&paint_rgba(effective, 320, 160))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string())),
        "browser-shell" => {
            let doc = format!(
                "<!doctype html><html><head><style>{BROWSER_CSS}</style></head><body><main class='browser-shell'>{effective}</main></body></html>"
            );
            serde_json::to_vec(&paint_rgba(&doc, 640, 360))
                .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        "readme-render" => {
            let doc = format!(
                "<!doctype html><html><head><style>{README_CSS}</style></head><body class='markdown-body'>{effective}</body></html>"
            );
            serde_json::to_vec(&paint_rgba(&doc, 640, 360))
                .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        other => Err((
            status::ERR_UNKNOWN_CMD,
            format!(
                "unknown blitz command `{other}` (expected: info, parse, paint, browser-shell, readme-render)"
            ),
        )),
    }
}

export_ay_plugin!(
    name: "blitz",
    version: env!("CARGO_PKG_VERSION"),
    caps: cap::HTML_CSS | cap::HYBRID_GPU_CPU,
    handler: handle
);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_layout_and_paints_real_rgba_pixels() {
        let out = parse_and_layout("<div style='width:240px;height:80px'>hello</div>");
        assert_eq!(out["ok"], true);
        let boxes = out["layout"].as_array().expect("layout array");
        assert!(
            boxes
                .iter()
                .any(|b| b["tag"] == "div" && b["width"] == 240.0 && b["height"] == 80.0)
        );

        let painted = paint_rgba(
            "<div style='width:120px;height:60px;background:#3b82f6'></div>",
            160,
            96,
        );
        assert_eq!(painted["rgba_bytes"], 160 * 96 * 4);
        assert!(painted["non_zero_pixels"].as_u64().unwrap_or(0) > 0);
    }
}
