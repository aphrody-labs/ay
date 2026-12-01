# Runtime / Concurrency

- [Workers](runtime/workers.mdx) — Use Bun's Workers API to create and communicate with a new JavaScript instance running on a separate thread while sharing I/O resources with the main thread
- [ModuleGraph](runtime/module-graph.mdx) — Run many instances of one app in a single process with Bun.ModuleGraph. Each instance gets fresh module state and its own timers and I/O; compiled code is shared.
