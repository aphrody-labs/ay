# ay — Project Contract (Living, NHITL)

## Scope & Live State
- Repo: `aphrody-labs/ay` — flat zero-JSC, zero-WebKit Bun-style runtime (`src/*` + `crates/*`, single `Cargo.lock`), stock upstream `bun` canary + lean `ay` core loading `cdylib` plugins (`ay_boa`, `ay_blitz`, `ay_dioxus`, `ay_gpui`, `ay_egui`, `aui_abi`), in-tree `wgpu 30.0.2`/`naga 30.0.2`/`winit 0.30.13`, `.cloudflare/edge` (`ay-edge` API/Registry), `packages/*` (`@aphrody/aui`, `ay-plugin-sdk`, `ay-bun-kit`).
- Strictly ban JSC/WebKit crates; reuse in-tree `bun_*` crates; zero HTML/CSS portals in `.cloudflare/edge`.

## Evolution & Verification
- Update this file whenever plugins, crates, or SDK packages are added/removed.
- Verify with `bun run typecheck`, `bun test ./test`, `bun run check`, `gitleaks protect --staged`; commit explicit paths only.
