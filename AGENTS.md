# ay — Project Contract (Living, NHITL)

## Scope & Live State
- Repo: `aphrody-labs/ay` — flat zero-JSC, zero-WebKit browser + runtime, one Cargo workspace (`src/*` + `crates/*`, single `Cargo.lock`).
- `src/`: upstream-Bun layout. `bun_*` crates, `boa_*` (replaces JSC), `blitz_*`/`stylo_taffy` (replaces WebKit), `dioxus*`/`manganis*` (macros Bun lacks), lean core `ay`/`ay_*`, plugins `ay_boa`/`ay_blitz`/`ay_dioxus`.
- `crates/`: UI/GPU stack. `aui_*`, `gpui_*`, `egui*`, in-tree `wgpu`/`naga` 30.0.2, plugins `ay_gpui`/`ay_egui`/`aui_abi`.
- AUI pillars (`impeccable`, `phosphor`, `hallmark`, `ui-ux-pro-max`, `modern-web-guidance`, `claude-seo`): `crates/aui_design/src/pillars.rs`, `aui pillars`, `@aphrody/aui/pillars`; data under `packages/*`.
- `.cloudflare/edge` (`ay-edge`), `packages/*` (`@aphrody/aui`, `ay-plugin-sdk`, `ay-bun-kit`). Zero HTML/CSS portals.

## Gates
- `bun run check` = lockfile ban, `ay_cli` bloat + 6 MiB, `cargo fmt/clippy/test`, `bun run lint`, `bun run fmt:check`, `bun run typecheck`, `bun test ./test` (incl. `test/internal/source-lints.test.ts`).
- Before tests build the cdylibs and `aui` with LLVM (a cranelift default rustc aborts in the SIMD paths): `CARGO_PROFILE_DEV_CODEGEN_BACKEND=llvm cargo build -p aui_abi -p aui_cli -p ay_boa -p ay_blitz -p ay_dioxus -p ay_gpui -p ay_egui`. CI runs ubuntu, macos, windows.
- Fresh clone: `bun scripts/vendor-patches.ts`, then `bun scripts/codegen/bun.ts` (needs the epoch `bun` sibling at the rev pinned in Cargo.toml).
- gpui* come from the `gpuix` branch of aphrody-labs/zed (gpui plus gpuix's patches, rev pinned in Cargo.toml), not zed main: `gpuix-native` and `gpui_terminal` are gpuix code and need those APIs. Move the pin by rebasing that branch, never by copying crates back.
- Update this file when plugins, crates or packages change; commit explicit paths; `gitleaks protect --staged`.
