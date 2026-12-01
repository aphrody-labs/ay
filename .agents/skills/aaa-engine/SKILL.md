---
name: aaa-engine
description: "Game-engine work on the real pieces: apps/crates/studio/world (Engine config, DDC, world.lock.toml), aui (GPUI/Bevy/wgpu crates), yoyo submodules bevy/blitz/anyrender/fyrox. Frame-budget and upscaler targets are Planned goals, not measured results."
---

# AAA engine (current layout)

> Status: the old `aphrody` monorepo (crates/aphrody-world, crates/wgpu, `aphrody-os`, `aphrody-linux`, `fw-edge`) is gone. Frame-time, FPS, DLSS 5 and chunk-count figures once quoted here were not reproducible and are removed.

## Real locations

| Concern | Location |
| :-- | :-- |
| World runtime, Engine config/content/shaders, DDC, pinned external SHAs | `apps/crates/studio/world` (`Engine/`, `world.lock.toml`, `web/`) |
| GPUI, wgpu platform crates, UI | `aui/crates/{gpui,gpui_wgpu,gpui_platform,aui_ui,aui_core,aui_wgsl,aui_craft}` |
| Bevy, Blitz, AnyRender, Fyrox (upstream study/integration) | `yoyo/{bevy,blitz,anyrender,fyrox}` submodules |
| Studio compositor, desktop, design | `apps/crates/studio/{compositor,desktop,design,ui,wayland}` |
| Edge/CDN for streamed assets | `apps/crates/cloud/edge`, `apps/crates/cloud/drive` |
| Wasm toolchain | `awc/crates/awc_cli` |

## Planned targets (goals, not facts)

- 4K at 120 FPS (8.33 ms/frame) with a CPU/GPU/upscale/present budget split to be defined and then measured.
- Upscalers: DLSS (NVIDIA Streamline) and FSR on native, a pure-WGSL temporal upscaler for WebGPU/Wasm.
- World Partition streaming of content-addressed chunks with HTTP `Range`/`ETag`.

Any number added back must name the command and machine that produced it.

## Gate

Pin external SHAs only in `apps/crates/studio/world/world.lock.toml`; verify the lock and cook through the scripts under `apps/crates/studio/world/Engine/Build` before claiming a build is reproducible.
