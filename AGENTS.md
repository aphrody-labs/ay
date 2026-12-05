# ay: agent contract

ay is the fused Aphrody stack (Chromium-style `third_party/<name>/src` layout): bunix (Bun + WebGPU + Wasmtime + Kitesurf + NSH + craft-libs/GPUI FFI), Boa (no JSC), Blitz (no WebKit), lightened Zed, Cloudflare OS/unkernel, niri Wayland compositor, and Auto/aphrody.com apps.

## Tree
- `third_party/<name>/src`: each upstream as a shallow gitlink; `.gitmodules` pins URL, branch and revision; `third_party/<name>/README.upstream` records URL, license and role.
  - `bunix` (`aphrody-labs/bunix`, `main`): single Bun runtime — owns `vendor/kitesurf`, `vendor/nsh` (`host-js`), `vendor/wgpu`, `vendor/wasmtime`, `vendor/craft-libs` without duplication.
  - `os` (`aphrody-labs/os`, `main`): Cloudflare OS, `unkernel`, gatekeepers.
  - `niri` (`aphrody-labs/niri`, `main`): Wayland compositor + KDL themes.
  - `apps` (`aphrody-labs/apps`, `main`): Auto SaaS + aphrody.com Wayland desktop + edge + extension.
  - `zed` (`aphrody-labs/zed`, `gpuix`), `boa` (`boa-dev/boa`), `blitz` (`DioxusLabs/blitz`), `rust-analyzer` (`aphrody-labs/rust-analyzer`, `aphrody`).
- Own code lives in top-level directories next to `third_party/` (`content/`, `base/`, `headless/`, `ui/`) and depends on `third_party/*/src` by path. Never copy or duplicate upstream code.
- `archive/`: previous ay crates and packages, read-only.

## Rules
- Upstream changes are pushed commits on our forks, never unpushed edits inside a gitlink.
- No wrapper that shells out to a real bun, Zed or browser.
- Gates: `just check|test|build|shell-check` (`justfile`). Wrap heavy cargo commands in `flock /tmp/bunix-build.lock`.
- Commit explicit paths; `gitleaks protect --staged --no-banner` before each commit.
