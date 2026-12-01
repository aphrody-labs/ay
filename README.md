<h1 align="center">ay</h1>

<p align="center">
  <b>Zero-JSC, zero-WebKit Rust runtime, GPU/UI engine stack, and dynamic <code>cdylib</code> plugin host.</b><br>
  Pairs upstream <code>bun</code> canary with a pure-Rust <code>ay</code> core that lazily loads engine plugins on demand.
</p>

<p align="center">
  <img alt="Core Rust" src="https://img.shields.io/badge/core-forbid(unsafe)-b7410e?style=flat-square&logo=rust">
  <img alt="Zero JSC / Zero WebKit" src="https://img.shields.io/badge/JSC%20%2F%20WebKit-0-2d81ff?style=flat-square">
  <img alt="License: MIT OR Apache-2.0" src="https://img.shields.io/badge/license-MIT%20%2F%20Apache--2.0-3a3a3a?style=flat-square">
</p>

## Quick Start

```bash
bun run vendor-patches        # materialize upstream vendor patches
bun run build:core            # build lean `ay` core binary
bun run build:plugins         # build dynamic cdylib plugins
```

## Commands

```bash
ay doctor                     # verify toolchains, zero-JSC invariant, and installed plugins
ay graph . --ts               # pure-Rust Cargo DAG cycle/orphan check + fallow TS graph
ay eval "1 + 2"               # evaluate JS via dynamically loaded boa plugin
ay lock-audit Cargo.lock      # audit Cargo.lock duplicate crate versions
bun run typecheck && bun test ./test
```
