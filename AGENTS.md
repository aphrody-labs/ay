# ay — Unified Flat Zero-JSC Bun-Style Runtime, AUI Design/GPU Stack & Dynamic Plugin Workspace

## Dual-Binary Speed & Pragmatic Policy

- **`bun` / `bun.exe`**: Stays 100% stock upstream `oven-sh/bun` `1.4.x` canary — zero fork drift, instant startup, zero-copy bridge to native Rust plugins via `bun:ffi` (`packages/aui`, `packages/aui-plugin`, `packages/ay-plugin-sdk`).
- **`ay` / `ay.exe`**: Lean pure-Rust core binary (**~49 crates**, `< 6 MiB` stripped, `#![forbid(unsafe_code)]`, ZERO JSC/WebKit/UI/GPU compiled in) carrying all custom runtime/depot/bridge features and loading heavy engines lazily as dynamic `cdylib` plugins via `ay_plugin_host` (`libloading 0.9.1`).
- **Pragmatic Zero-JSC / Zero-WebKit Policy**: Strictly bans `javascriptcore`, `javascriptcore-rs`, `jsc`, `bun_jsc`, `webkit`, and `webkit2gtk` in `ay`. Vital non-JSC native C/C++ crates (`bun_simdutf_sys`, `bun_mimalloc_sys`, `bun_libuv_sys`, `bun_spawn_sys`, `bun_icu_data`) and pragmatic fallbacks (`skia`/`v8` only if no replacement exists) are NOT artificially banned.

## Flat Single-Workspace Topology (`members = ["src/*", "crates/*"]`, ONE `Cargo.lock`)

- **`src/*`** — Flat Bun-style crates (zero nested sub-workspaces, zero silo folders):
  - Lean core: `ay`, `ay_cli`, `ay_core`, `ay_net`, `ay_depot`, `ay_bridge`, `ay_plugin_abi`, `ay_plugin_host`
  - Disassembled non-JSC Bun crates: `bun_*` (`bun_core`, `bun_sys`, `bun_paths`, `bun_wyhash`, `bun_pod`, `bun_http1`, `bun_css_derive`, `bun_md`, `bun_semver`, `bun_tar`, `bun_zstd*`, etc.)
  - Disassembled upstream engines (unified versions via `[patch.crates-io]`):
    - `boa_*` (`0.22.0` + Kitesurf interner patch) + flat plugin `src/ay_boa`
    - `blitz_*` (`0.3.0-beta.6` + Kitesurf-patched `taffy`, `parley`, `stylo`, `selectors`, `anyrender`, `anyrender_vello_cpu`, `vello_common`, `vello_cpu`, `usvg`) + flat plugin `src/ay_blitz`
    - `dioxus*`, `subsecond*`, `manganis*`, `generational_box`, `const_serialize*` (`0.8.0-alpha.4`) + flat plugin `src/ay_dioxus`
- **`crates/*`** — Exact transitive closure (0 Zed IDE bloat):
  - First-party AUI: `aui_core`, `aui_design`, `aui_ui`, `aui_craft`, `aui_wgsl`, `aui_macros`, `aui_compiler`, `aui_unified`, `aui_abi`, `aui_cli`, `aui_rune_gpui`, `rune_motion`, `gpuix_native`
  - In-tree GPU/Shader/Windowing: `wgpu 30.0.2` (`wgpu*`), `naga 30.0.2` (5 backends: WGSL/SPIR-V/MSL/HLSL/GLSL), `winit 0.30.13`
  - Unified GPUI (`gpui*` + `gpui_windows` hybrid GPU↔CPU failover) & `egui*` (`0.37.0`) + flat plugins `crates/ay_gpui`, `crates/ay_egui`
  - Minimal transitive support only (`collections`, `rope`, `sum_tree`, `scheduler`, `http_client*`, `reqwest_client`, `refineable*`, `zlog`, `ztracing*`, `bench_metrics`)
- **`packages/*`** — Bun/TS SDKs (`@aphrody/aui` including live `@aphrody/aui/ecosystem`, `aui-plugin`, `ay-plugin-sdk`, `ay-bun-kit` MCP+LSP server, `bun-debug-adapter-protocol`, `bun-inspector-protocol`, `bun-vscode`) + 6 fused ecosystem repos (`impeccable`, `hallmark`, `claude-seo`, `phosphor-homepage`, `modern-web-guidance`, `ui-ux-pro-max`).
- **`patches/` & `scripts/vendor-patches.ts`** — Real Cloudflare Kitesurf patch series (82 patches across 10 crates materialized into `.cache/vendor-patched/` + 1 on `boa_interner`) + `bun`, `zed`, `opencode-rune`, `overlays`.
- **`docs/design-specs/` & `.agents/skills/`** — 71 skills (22 unified Bun skills + 664 reference files, 41 design/web/SEO/icons, 8 graphics/UI including `wgpu-naga-winit` & `upstream-showcases`), plus 253 upstream examples (`examples/upstream/`), 55 docs (`docs/upstream/`), and 10 scripts (`scripts/upstream/`).

## Upstream Bun Engineering Conventions (from `oven-sh/bun` `src/AGENTS.md` & `REVIEW.md`)

- **Prefer in-tree `bun_*` crates over duplicates**: use `bun_sys`, `bun_paths`, `bun_core`, `bun_wyhash`, `bun_pod`, `bun_http_types` instead of duplicating helpers across crates.
- **Error handling**: never `.unwrap()` on fallible OS/user paths; return typed `Result<T, E>`; never swallow failures (`catch {}`).
- **Memory & FFI safety**: single named owner freed once by the same allocator (`ay_plugin_free`); bounds-check untrusted lengths/pointers; every `unsafe` block has an accurate `// SAFETY:` comment; pure Rust crates enforce `#![forbid(unsafe_code)]`; thin FFI crates enforce `unsafe_op_in_unsafe_fn = "deny"`.
- **Testing discipline**:
  - Drain subprocess pipes concurrently (`await Promise.all([proc.stdout.text(), proc.stderr.text(), proc.exited])`).
  - Assert `stdout`/`stderr` BEFORE `exitCode === 0`.
  - Use `port: 0` for local servers; never hit public internet in tests; never use bare `sleep` to wait for conditions.
  - Delete dead code in the same change that makes it dead; zero stubs or disabled feature facades.

## Verification

- Materialize Kitesurf vendor patches: `bun run vendor-patches`
- Core lean gate & size budget: `bun run check`
- Core + all 6 flat plugins: `bun run test:rust && bun run build:core && bun run build:plugins`
- Bun/TS typecheck, tests, ecosystem CLI & showcase: `bun run typecheck && bun test ./test && bun run ecosystem summary && bun run showcase`
