//! Unified flat `cdylib` plugin (`libay_dioxus`) wiring REAL in-tree:
//! - `dioxus 0.8` (`rsx!` const-builder + `VirtualDom`)
//! - `dioxus-native` + `dioxus-native-dom` (`DioxusDocument` backed by Kitesurf-patched Stylo/Taffy/Parley + `vello-gpu`/`vello-cpu`)
//! - `subsecond` (`subsecond::call` hot-patching jump-table wrapper)
//! - `dioxus-ssr`, `dioxus-rsx` (`CallBody`), `dioxus-autofmt` (`try_fmt_file`), `dioxus-rsx-rosetta`.

#![allow(unsafe_code)]

use ay_plugin_abi::{cap, export_ay_plugin, status};
use blitz_dom::{Document, DocumentConfig};
use blitz_traits::shell::{ColorScheme, Viewport};
use dioxus::prelude::*;
use dioxus_autofmt::{IndentOptions, IndentType, try_fmt_file};
use dioxus_native_dom::DioxusDocument;
use dioxus_rsx::CallBody;
use dioxus_rsx_rosetta as rsx_rosetta;

fn demo_native_app() -> Element {
    rsx! {
        main { style: "width: 640px; height: 320px; display: flex; flex-direction: column;",
            header { style: "width: 640px; height: 64px;",
                h1 { "Aphrody Dioxus Native 0.8" }
            }
            section { style: "width: 640px; height: 256px;",
                p { "DioxusDocument + VirtualDom + Kitesurf-patched Stylo/Taffy/Parley" }
            }
        }
    }
}

fn render_card_ssr(title: String) -> String {
    subsecond::call(|| {
        dioxus_ssr::render_element(rsx! {
            section { class: "ay-dioxus-card",
                h1 { "{title}" }
                p { "Rendered by in-tree Dioxus 0.8 rsx! const-builder + subsecond + dioxus-ssr" }
            }
        })
    })
}

fn build_native_document_layout() -> serde_json::Value {
    let vdom = VirtualDom::new(demo_native_app);
    let mut doc = DioxusDocument::new(
        vdom,
        DocumentConfig {
            viewport: Some(Viewport::new(1280, 720, 1.0, ColorScheme::Dark)),
            ..DocumentConfig::default()
        },
    );
    doc.initial_build();
    doc.inner_mut().resolve(0.0);

    let inner = doc.inner();
    let mut boxes = Vec::new();
    let root_id = inner.root_element().id;
    let mut stack = vec![root_id];
    while let Some(id) = stack.pop() {
        if let Some(node) = inner.get_node(id) {
            if let Some(el) = node.element_data() {
                let layout = node.final_layout();
                boxes.push(serde_json::json!({
                    "id": format!("{id:?}"),
                    "tag": &*el.name.local,
                    "width": layout.size.width,
                    "height": layout.size.height,
                }));
            }
            for &child in node.children.iter().rev() {
                stack.push(child);
            }
        }
    }

    serde_json::json!({
        "ok": true,
        "engine": "dioxus-native + DioxusDocument + VirtualDom + Kitesurf Stylo/Taffy",
        "renderers": ["vello-gpu (wgpu 30.0.2)", "vello-cpu (Kitesurf softbuffer)"],
        "subsecond": true,
        "elements": boxes.len(),
        "layout": boxes,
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
            "plugin": "dioxus",
            "version": env!("CARGO_PKG_VERSION"),
            "dioxus_native": true,
            "subsecond": true,
            "const_rsx_builder": true,
            "commands": ["info", "native-doc", "ssr", "html-to-rsx", "check", "fmt"],
        }))
        .map_err(|e| (status::ERR_RUNTIME, e.to_string())),
        "native-doc" => serde_json::to_vec(&build_native_document_layout())
            .map_err(|e| (status::ERR_RUNTIME, e.to_string())),
        "ssr" => {
            let title = if text.trim().is_empty() {
                "Aphrody Dioxus 0.8".to_owned()
            } else {
                text.trim().to_owned()
            };
            serde_json::to_vec(&serde_json::json!({
                "ok": true,
                "subsecond": true,
                "html": render_card_ssr(title),
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        "html-to-rsx" => {
            let html = if text.trim().is_empty() {
                "<div class=\"card\"><h1>Hello</h1></div>"
            } else {
                text
            };
            let dom = rsx_rosetta::Dom::parse(html)
                .map_err(|e| (status::ERR_RUNTIME, format!("HTML parse error: {e}")))?;
            let body = rsx_rosetta::rsx_from_html(&dom);
            let rsx_code =
                dioxus_autofmt::write_block_out(&body).unwrap_or_else(|| "rsx! {}".to_owned());
            serde_json::to_vec(&serde_json::json!({
                "ok": true,
                "rsx": rsx_code,
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        "check" => {
            let src = if text.trim().is_empty() {
                "div { class: \"hero\", h1 { \"Aphrody\" } }"
            } else {
                text
            };
            let body: CallBody = syn::parse_str(src)
                .map_err(|e| (status::ERR_RUNTIME, format!("RSX parse error: {e}")))?;
            serde_json::to_vec(&serde_json::json!({
                "ok": true,
                "roots": body.body().roots.len(),
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        "fmt" => {
            let src = if text.trim().is_empty() {
                "fn app() -> Element { rsx! { div { class: \"x\", h1 { \"Hello\" } } } }"
            } else {
                text
            };
            let parsed = syn::parse_file(src)
                .map_err(|e| (status::ERR_RUNTIME, format!("Rust parse error: {e}")))?;
            let blocks = try_fmt_file(
                src,
                &parsed,
                IndentOptions::new(IndentType::Spaces, 4, false),
            )
            .map_err(|e| (status::ERR_RUNTIME, format!("RSX autofmt error: {e}")))?;
            serde_json::to_vec(&serde_json::json!({
                "ok": true,
                "blocks": blocks,
            }))
            .map_err(|e| (status::ERR_RUNTIME, e.to_string()))
        }
        other => Err((
            status::ERR_UNKNOWN_CMD,
            format!(
                "unknown dioxus command `{other}` (expected: info, native-doc, ssr, html-to-rsx, check, fmt)"
            ),
        )),
    }
}

export_ay_plugin!(
    name: "dioxus",
    version: env!("CARGO_PKG_VERSION"),
    caps: cap::UI_NATIVE | cap::UI_MACROS | cap::DX_CLI | cap::HYBRID_GPU_CPU,
    handler: handle
);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_real_dioxus_native_document_and_ssr() {
        let html = render_card_ssr("Dioxus Native".to_owned());
        assert!(html.contains("<h1>Dioxus Native</h1>"));

        let native = build_native_document_layout();
        assert_eq!(native["ok"], true);
        let boxes = native["layout"].as_array().expect("layout boxes");
        assert!(
            boxes
                .iter()
                .any(|b| b["tag"] == "main" && b["width"] == 640.0)
        );
    }
}
