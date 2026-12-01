# ay

> Flat Zero-JSC, Zero-WebKit Bun-Style Runtime, AUI Design/GPU Stack (`wgpu 30.0.2` / `naga 30.0.2` / `winit 0.30.13`) & Dynamic `cdylib` Plugin Workspace

## Architecture

- **`bun` / `bun.exe`**: 100% stock upstream `oven-sh/bun` `1.4.x` canary — zero fork drift, zero-copy FFI bridge to native Rust plugins (`packages/aui`, `packages/aui-plugin`, `packages/ay-plugin-sdk`, `packages/ay-bun-kit`).
- **`ay` / `ay.exe`**: Lean pure-Rust core binary (`1.51 MiB` stripped, **49 crates**, `#![forbid(unsafe_code)]`, ZERO JSC/WebKit/UI/GPU compiled in) lazily `dlopen`ing 6 flat `cdylib` plugins via `ay_plugin_host` (`libloading 0.9.1`).
- **Single Flat Workspace** (`members = ["src/*", "crates/*"]`, ONE `Cargo.toml`, ONE `Cargo.lock`, ZERO critical duplicate versions):
  - **`src/*`**: Lean core (`ay`, `ay_cli`, `ay_core`, `ay_net`, `ay_depot`, `ay_bridge`, `ay_plugin_abi`, `ay_plugin_host`), disassembled non-JSC `bun_*` crates, `boa_*` (`0.22.0`), `blitz_*` (`0.3.0-beta.6` + Kitesurf patches), `dioxus*` / `subsecond*` (`0.8.0-alpha.4`), and flat plugins `ay_boa`, `ay_blitz`, `ay_dioxus`.
  - **`crates/*`**: First-party `aui_*` (`aui_core`, `aui_design`, `aui_ui`, `aui_craft`, `aui_wgsl`, `aui_macros`, `aui_compiler`, `aui_unified`, `aui_abi`, `aui_cli`), in-tree `wgpu 30.0.2` + `naga 30.0.2` (WGSL/SPIR-V/MSL/HLSL/GLSL) + `winit 0.30.13`, `gpui*` + `gpui_windows` hybrid GPU↔CPU failover, `egui*` (`0.37.0`), and flat plugins `ay_gpui`, `ay_egui`.
  - **`packages/*`**: `@aphrody/aui` (including live `@aphrody/aui/ecosystem`), `aui-plugin`, `ay-plugin-sdk`, `ay-bun-kit` (unified Bun MCP + LSP server), `bun-debug-adapter-protocol`, `bun-inspector-protocol`, `bun-vscode`, and 6 fused ecosystem repos (`impeccable`, `hallmark`, `claude-seo`, `phosphor-homepage`, `modern-web-guidance`, `ui-ux-pro-max`).
  - **`.agents/skills/`**: 71 live skills (22 unified Bun skills + 664 reference files, 41 design/web/SEO/icon skills, 8 graphics/UI skills including `wgpu-naga-winit` and `upstream-showcases`), plus 253 upstream examples (`examples/upstream/`), 55 upstream docs (`docs/upstream/`), and 10 upstream scripts (`scripts/upstream/`).

## Verification & Benchmarks

```bash
bun run vendor-patches
bun run check
bun run typecheck
bun test ./test/bun-unified.test.ts ./test/ecosystem.test.ts
bun run ecosystem summary
bun run bun:info
bun run bench:hyperfine
ay lock-audit Cargo.lock --json
```
