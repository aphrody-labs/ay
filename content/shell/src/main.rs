//! Usage: ay-shell <page.html> <out.png> [css-width-px]
//! Parses the page, resolves styles and layout, paints it with Vello CPU and writes a PNG.

use anyrender::{AntiAliasing, PaintScene as _, render_to_buffer};
use anyrender_vello_cpu::VelloCpuImageRenderer;
use blitz_dom::{DocumentConfig, util::Color};
use blitz_html::HtmlDocument;
use blitz_net::Provider;
use blitz_paint::paint_scene;
use blitz_traits::shell::{ColorScheme, Viewport};
use peniko::Fill;
use peniko::kurbo::Rect;
use std::{fs::File, io::BufWriter, path::PathBuf, process::ExitCode, sync::Arc};

const SCALE: f64 = 1.0;
const MIN_HEIGHT: u32 = 600;
const MAX_HEIGHT: u32 = 8000;

#[tokio::main]
async fn main() -> ExitCode {
    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("ay-shell: {e}");
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), String> {
    let mut args = std::env::args().skip(1);
    let page = PathBuf::from(args.next().ok_or("usage: ay-shell <page.html> <out.png> [width]")?);
    let out = PathBuf::from(args.next().ok_or("usage: ay-shell <page.html> <out.png> [width]")?);
    let width: u32 = match args.next() {
        Some(w) => w.parse().map_err(|e| format!("width: {e}"))?,
        None => 1200,
    };

    let html = std::fs::read_to_string(&page).map_err(|e| format!("{}: {e}", page.display()))?;
    let base = url::Url::from_file_path(page.canonicalize().map_err(|e| e.to_string())?)
        .map_err(|_| "page path is not absolute".to_string())?;

    let net = Arc::new(Provider::new(None));
    let mut doc = HtmlDocument::from_html(
        &html,
        DocumentConfig {
            base_url: Some(base.to_string()),
            net_provider: Some(Arc::clone(&net) as _),
            viewport: Some(Viewport::new(
                (width as f64 * SCALE) as u32,
                MIN_HEIGHT * SCALE as u32,
                SCALE as f32,
                ColorScheme::Light,
            )),
            ..Default::default()
        },
    );

    // Pending stylesheets and images arrive through the net provider; resolve until it drains.
    while !net.is_empty() {
        doc.resolve(0.0);
    }
    doc.as_mut().resolve(0.0);

    let content_h = doc.as_ref().root_element().final_layout().size.height as f64;
    let px_w = (width as f64 * SCALE) as u32;
    let px_h = (content_h.max(MIN_HEIGHT as f64).min(MAX_HEIGHT as f64) * SCALE) as u32;

    let pixels = render_to_buffer::<VelloCpuImageRenderer, _>(
        |scene| {
            scene.fill(
                Fill::NonZero,
                Default::default(),
                Color::WHITE,
                Default::default(),
                &Rect::new(0.0, 0.0, px_w as f64, px_h as f64),
                AntiAliasing::Enabled,
            );
            paint_scene(scene, doc.as_mut(), SCALE, px_w, px_h, 0, 0);
        },
        px_w,
        px_h,
    );

    let file = File::create(&out).map_err(|e| format!("{}: {e}", out.display()))?;
    let mut enc = png::Encoder::new(BufWriter::new(file), px_w, px_h);
    enc.set_color(png::ColorType::Rgba);
    enc.set_depth(png::BitDepth::Eight);
    let mut w = enc.write_header().map_err(|e| e.to_string())?;
    w.write_image_data(&pixels).map_err(|e| e.to_string())?;
    w.finish().map_err(|e| e.to_string())?;
    println!("{}x{} -> {}", px_w, px_h, out.display());
    Ok(())
}
