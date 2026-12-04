---
name: bun-conventions
description: Real upstream oven-sh/bun Rust, FFI, memory safety, error handling, and Bun test conventions distilled from bun/AGENTS.md, bun/src/AGENTS.md, and bun/REVIEW.md. Use when writing or reviewing Rust crates, FFI plugins, or Bun tests in ay.
---

# Bun Real Conventions (from `oven-sh/bun`)

Reference copies live in `docs/design-specs/bun-conventions/`:
- `RUST_CONVENTIONS.md` (`bun/src/AGENTS.md`)
- `REVIEW.md` (`bun/REVIEW.md`, distilled from ~2,500 merged PRs)
- `TEST_CONVENTIONS.md` (`bun/test/AGENTS.md`)
- `LANDING_PRS.md` (`bun/.claude/docs/landing-prs.md`)

## Non-Negotiable Rules
1. **Flat single Cargo workspace**: `members = ["src/*", "crates/*"]` rooted at `Cargo.toml` — one `Cargo.lock`, zero nested sub-workspaces.
2. **Prefer in-tree `bun_*` crates over `std`/duplicates**: `bun_sys`, `bun_paths`, `bun_core`, `bun_wyhash`, `bun_pod`, `bun_http_types`. Never duplicate utilities across crates.
3. **Zero `.unwrap()` on fallible paths**: Return typed `Result<T, E>` (each crate defines its own error enum). Never swallow failures (`catch {}`).
4. **Memory & FFI safety**: Single named owner released once with the same allocator (`ay_plugin_free`). Bounds-check untrusted lengths/pointers before reading. Every `unsafe` block has an accurate `// SAFETY:` comment. Pure Rust crates use `#![forbid(unsafe_code)]`; thin FFI crates use `unsafe_op_in_unsafe_fn = "deny"`.
5. **Testing discipline**:
   - Drain subprocess pipes concurrently: `await Promise.all([proc.stdout.text(), proc.stderr.text(), proc.exited])`.
   - Assert stdout/stderr BEFORE asserting `exitCode === 0`.
   - Never contact public internet; always use `port: 0` for local servers; never use bare `sleep` to wait for a condition.
   - Delete dead code in the same change that makes it dead; no stubs or empty files.
