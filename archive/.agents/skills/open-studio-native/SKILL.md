---
name: open-studio-native
description: Native pure-Rust + Bun fusion of nexu-io/open-design, nexu-io/openmotion, and nexu-io/opengame optimized for Bevy, GPUI, wgpu, WebGPU, Wasm32, Craft (craft-libs/craft-anything/craft-apps), Impeccable, AllMark, Design.md, and Google Material Design 3.
---

# Open Studio Native (`open-design` + `openmotion` + `opengame` -> Rust/Bun)

Zero Electron/Node bloat: compiles `Design.md`, `Motion.md`, and `Game.md` studio blueprints directly via `crates/yoyo_ai` (`yoyo-ai studio <design|motion|game>`) and `aui` (`aui_design`, `aui_craft`, `aui_wgsl`, `gpui`).

## Native Target Mapping
- **Design (`nexu-io/open-design`)**: `Design.md` + Google Material Design 3 + Impeccable + AllMark tokens -> `aui_design::Tokens` + `aui_craft::Canvas` + `gpui::div` + `naga` WGSL uniforms (`yoyo-ai studio design <name>`).
- **Motion (`nexu-io/openmotion`)**: `Motion.md` 120 FPS cubic-bezier/spring tracks -> pure-Rust frame evaluator (`yoyo-ai studio motion <name>`) driving GPUI/Bevy/WebGPU timelines.
- **Game (`nexu-io/opengame`)**: 3D/mini-game blueprints -> Bevy 0.20 ECS + Avian3D physics + `wgpu` v30 / WebGPU `wasm32-unknown-unknown` (`yoyo-ai studio game <name>`).
