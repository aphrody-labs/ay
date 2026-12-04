---
name: wgpu-naga-winit
description: Authoritative in-tree reference for wgpu 30.0.2, naga 30.0.2 (all 5 backends: WGSL, SPIR-V, MSL, HLSL, GLSL), and winit 0.30.13 in `ay` (`crates/wgpu*`, `crates/naga`, `crates/winit`), including exact 30.x/0.30.x API signatures, breaking changes, shader cross-compilation, windowing lifecycle, and zero-duplicate Cargo rules.
---

# In-Tree `wgpu 30.0.2` + `naga 30.0.2` (5 Backends) + `winit 0.30.13`

All three stacks live directly **in-tree** in `/home/ay/src/ay/crates/` and are unified to ONE exact version in `Cargo.lock` via `[patch.crates-io]`:
- `crates/wgpu`, `crates/wgpu_core`, `crates/wgpu_hal`, `crates/wgpu_types`, `crates/wgpu_naga_bridge`, `crates/wgpu_core_deps_*` -> **`30.0.2`**
- `crates/naga`, `crates/naga_types` -> **`30.0.2`** (features: `wgsl-in`, `wgsl-out`, `spv-out`, `msl-out`, `hlsl-out`, `glsl-out`)
- `crates/winit` -> **`0.30.13`** (features: `rwh_06`, `wayland`, `x11`, `wayland-dlopen`, `wayland-csd-adwaita-notitle`)

Recovered upstream flagship examples & docs:
- `examples/upstream/wgpu/` (35 files: boids, cube, compute, shadows, ray tracing, skybox, water)
- `examples/upstream/winit/` (14 files: `application.rs`, `control_flow.rs`, `clipboard.rs`, `dnd.rs`, `ime.rs`, `popup.rs`, `pump_events.rs`, `run_on_demand.rs`)
- `docs/upstream/wgpu/` & `docs/upstream/winit/`

---

## 1. `wgpu 30.0.2` — Exact API & Critical 30.x Invariants

### Instance & Backend Features (CRITICAL)
- `wgpu::Instance::new(desc: InstanceDescriptor)` takes **`InstanceDescriptor` BY VALUE** (NOT `&InstanceDescriptor` as in 24.x–27.x).
- `InstanceDescriptor::from_env_or_default()` was **removed in 30.x**; use `InstanceDescriptor::new_without_display_handle_from_env()` (headless/CLI/compute) or `InstanceDescriptor::new_with_display_handle_from_env(Box::new(event_loop.owned_display_handle()))` (windowed Wayland/GLES/Vulkan with `winit`).
- `Instance::new` **panics** if `Instance::enabled_backend_features().is_empty()`. Workspace `wgpu` defaults to `wgsl` only; any crate that constructs an `Instance` MUST enable platform backends:
  ```toml
  wgpu = { workspace = true, features = ["vulkan", "gles", "dx12", "metal", "wgsl"] }
  ```
- `instance.enumerate_adapters(wgpu::Backends::all())` returns `impl Future<Output = Vec<Adapter>>` (async in 30.x; drive synchronously in CLI/tests via `pollster::block_on(...)`).
- `instance.request_adapter(&RequestAdapterOptions { ... })` returns `Result<Adapter, RequestAdapterError>` (not `Option<Adapter>`).

### Adapter -> Device & Queue
- `adapter.request_device(&DeviceDescriptor { ... })` returns `impl Future<Output = Result<(Device, Queue), RequestDeviceError>>` (single argument `&DeviceDescriptor`, no `trace_path` 2nd arg).
- `adapter.get_info()` gives `name`, `vendor`, `device`, `device_type` (`DiscreteGpu | IntegratedGpu | VirtualGpu | Cpu | Other`), `backend` (`Vulkan | Metal | Dx12 | Gl | BrowserWebGpu`), `driver`, `driver_info`.
- `adapter.limits()` gives exact hardware caps (`max_texture_dimension_2d`, `max_compute_workgroup_size_x`, `max_bind_groups`).
- Zero-copy upload: `queue.write_buffer(&buf, offset, bytes)` or `queue.write_buffer_with(&buf, offset, size)` returning `QueueWriteBufferView`.

### Surface + Window Ownership (`Surface<'window>`)
- Pass `Arc<winit::window::Window>` to `instance.create_surface(Arc::clone(&window))` to obtain `Surface<'static>` cleanly without self-referential borrow issues.
- Reconfigure surface on every `WindowEvent::Resized(size)` when `size.width > 0 && size.height > 0` (guard against 0×0 minimize panics!).
- Handle `SurfaceError::Lost | SurfaceError::Outdated` by reconfiguring; `SurfaceError::OutOfMemory` fails cleanly or triggers `ay_gpui::hybrid` CPU fallback.

### Pipelines & Shaders
- `device.create_shader_module(ShaderModuleDescriptor { label, source: ShaderSource::Wgsl(Cow::Borrowed(src)) })`
- `device.create_render_pipeline(&RenderPipelineDescriptor { ... })` / `device.create_compute_pipeline(&ComputePipelineDescriptor { ... })`
- Always keep `wgpu` on ONE version (`30.0.2`): `anyrender_vello_cpu` MUST NOT activate `pixels_window_renderer` (which pulls `pixels 0.17` -> `wgpu 29.0.4`); use `softbuffer_window_renderer` + `wgpu 30.0.2`.

---

## 2. `naga 30.0.2` — All 5 Backends (WGSL, SPIR-V, MSL, HLSL, GLSL)

Canonical in-tree implementation: [`crates/aui_wgsl/src/aui_wgsl.rs`](file:///home/ay/src/ay/crates/aui_wgsl/src/aui_wgsl.rs) (`validate_and_reflect_wgsl` + `cross_compile_wgsl`).

### Frontends (`naga::front`)
- `naga::front::wgsl::parse_str(src) -> Result<Module, ParseError>` (format diagnostics via `err.emit_to_string(src)`).
- Also available: `naga::front::spv`, `naga::front::glsl`.

### Full Validator (`naga::valid`)
```rust
let mut validator = Validator::new(ValidationFlags::all(), Capabilities::all());
let info: ModuleInfo = validator.validate(&module)?;
```
Rejects type mismatches, invalid bindings, uninitialized layouts, and legacy GLSL before any GPU driver ever sees the shader.

### All 5 Backends (`naga::back`)
1. **Canonical WGSL (`wgsl-out`)**:
   ```rust
   naga::back::wgsl::write_string(&module, &info, naga::back::wgsl::WriterFlags::empty())?
   ```
2. **SPIR-V (`spv-out`, Vulkan / WebGPU IR)**:
   ```rust
   let words: Vec<u32> = naga::back::spv::write_vec(&module, &info, &naga::back::spv::Options::default(), None)?;
   assert_eq!(words[0], 0x0723_0203); // SPIR-V magic number
   ```
3. **MSL (`msl-out`, Apple Metal)**:
   ```rust
   let (msl, _tr) = naga::back::msl::write_string(
       &module, &info, &naga::back::msl::Options::default(), &naga::back::msl::PipelineOptions::default(),
   )?;
   ```
4. **HLSL (`hlsl-out`, DirectX 12)**:
   ```rust
   let mut hlsl = String::new();
   let opts = naga::back::hlsl::Options::default();
   let pipe = naga::back::hlsl::PipelineOptions::default();
   naga::back::hlsl::Writer::new(&mut hlsl, &opts, &pipe).write(&module, &info, None)?;
   ```
5. **GLSL (`glsl-out`, OpenGL / Vulkan GLSL 450 — per entry point!)**:
   ```rust
   let opts = naga::back::glsl::Options { version: naga::back::glsl::Version::Desktop(450), ..Default::default() };
   let pipe = naga::back::glsl::PipelineOptions { shader_stage: ep.stage, entry_point: ep.name.clone(), multiview: None };
   let mut w = naga::back::glsl::Writer::new(&mut glsl, &module, &info, &opts, &pipe, naga::proc::BoundsCheckPolicies::default())?;
   w.write()?;
   ```

---

## 3. `winit 0.30.13` — Exact `ApplicationHandler` Lifecycle & DPI Rules

### Modern 0.30 Trait-Based Loop (NO deprecated `EventLoop::run` closures!)
```rust
use winit::application::ApplicationHandler;
use winit::event::WindowEvent;
use winit::event_loop::{ActiveEventLoop, ControlFlow, EventLoop};
use winit::window::{Window, WindowAttributes, WindowId};
```
1. Build loop: `let event_loop = EventLoop::new()?;` (or `EventLoop::<MyUserEvent>::with_user_event().build()?`).
2. Set flow: `event_loop.set_control_flow(ControlFlow::Wait)` (reactive UI) or `ControlFlow::Poll` (continuous animation/game loop) or `ControlFlow::WaitUntil(instant)`.
3. Implement `ApplicationHandler<T>`:
   - `fn resumed(&mut self, event_loop: &ActiveEventLoop)`: **ONLY place to create windows and GPU surfaces** (required for Android/iOS/Wayland portability; handle redundant `resumed` calls idempotently!). Create windows via `event_loop.create_window(WindowAttributes::default().with_title(...).with_inner_size(LogicalSize::new(1280.0, 720.0)))`.
   - `fn window_event(&mut self, event_loop: &ActiveEventLoop, id: WindowId, event: WindowEvent)`: handle `CloseRequested` -> `event_loop.exit()`, `Resized(physical)` -> reconfigure `wgpu::Surface`, `ScaleFactorChanged`, `RedrawRequested` -> render & present, `KeyboardInput`, `CursorMoved`, `MouseInput`.
   - `fn suspended(&mut self, event_loop: &ActiveEventLoop)`: drop GPU surfaces on mobile.
4. Run via `event_loop.run_app(&mut app)?`, or pump non-blocking via `EventLoopExtPumpEvents::pump_app_events` / `EventLoopExtRunOnDemand::run_app_on_demand`.

### DPI & `rwh_06` Rules
- Always convert sizes with `LogicalSize::to_physical::<u32>(scale_factor)` and `PhysicalSize::to_logical::<f64>(scale_factor)`.
- Never enable `sctk-adwaita/crossfont` in `crates/winit`: it links `yeslogic-fontconfig-sys 5.0.0`, conflicting with `fontique 0.13`'s `yeslogic-fontconfig-sys 6.0.2`. Use `wayland-csd-adwaita-notitle` or `ab_glyph` (pure Rust).

### Live CLI Probes in `ay`
- `ay gpui wgpu-info` — live `wgpu::Instance` + physical adapter enumeration & hardware limits
- `ay gpui naga-compile [wgsl]` — live 5-backend Naga cross-compilation (SPIR-V magic `0x07230203`, MSL, HLSL, GLSL 450, WGSL)
- `ay gpui winit-probe` — live `winit 0.30.13` `WindowAttributes`, DPI 2× scaling, `ControlFlow`, platform backends
