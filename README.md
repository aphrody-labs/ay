# ay

The fused Aphrody stack in a Chromium-style layout: bunix (Bun + WebGPU + Wasmtime + Kitesurf + NSH), Boa (replaces JavaScriptCore), Blitz (replaces WebKit), lightened Zed, Cloudflare OS (`unkernel`), niri Wayland compositor, and Auto/aphrody.com apps.

| Path | What |
| --- | --- |
| `third_party/bunix/src` | bunix runtime (`aphrody-labs/bunix`, owns `vendor/kitesurf`, `vendor/nsh`, `vendor/wgpu`, `vendor/wasmtime`, `vendor/craft-libs`) |
| `third_party/os/src` | Cloudflare OS, Rust `unkernel`, gatekeepers (`aphrody-labs/os`) |
| `third_party/niri/src` | Wayland scrollable-tiling compositor and KDL themes (`aphrody-labs/niri`) |
| `third_party/apps/src` | Auto SaaS, aphrody.com Wayland desktop, edge, extension (`aphrody-labs/apps`) |
| `third_party/zed/src` | Zed and gpui (`aphrody-labs/zed`, `gpuix`) |
| `third_party/boa/src` | Boa: replaces JavaScriptCore |
| `third_party/blitz/src` | Blitz: replaces WebKit (used by `content/shell`) |
| `third_party/rust-analyzer/src` | Rust LSP (`aphrody-labs/rust-analyzer`, `aphrody`) |
| `content/shell` | Headless Blitz + Vello CPU HTML-to-PNG shell |
| `archive/` | Previous ay code, read-only |

Revisions: `.gitmodules` and each `third_party/<name>/README.upstream`. Checkout: `git submodule update --init --depth 1`.
