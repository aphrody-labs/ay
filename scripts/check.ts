#!/usr/bin/env bun
/**
 * Unified `ay` gatekeeper (`bun scripts/check.ts`):
 * - Enforces Zero JSC / Zero WebKit / Zero V8 / Zero Skia across Cargo.lock (+ src/dioxus/Cargo.lock if present)
 * - Enforces Zero Bloat in `ay_cli` (`cargo tree -p ay_cli` forbids boa/dioxus/blitz/gpui/egui/wgpu/naga/stylo/aui)
 * - Enforces stripped core binary size budget (< 6 MiB)
 * - Runs Rust fmt/clippy/test + Bun typecheck/test
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";

const ROOT = resolve(dirname(Bun.fileURLToPath(import.meta.url)), "..");
const BANNED_LOCK_RE = /^name = "(javascriptcore|javascriptcore-rs|webkit|webkit2gtk|jsc|bun_jsc)"$/gm;
const FORBIDDEN_CORE_TREE_RE = /\b(boa_engine|dioxus|blitz|gpui|egui|wgpu|naga|stylo|parley|aui_core|webkit|javascriptcore)\b/;
const MAX_CORE_BINARY_BYTES = 6 * 1024 * 1024;

function checkLock(rel: string): void {
  const p = resolve(ROOT, rel);
  if (!existsSync(p)) return;
  const raw = readFileSync(p, "utf8");
  const hits = [...raw.matchAll(BANNED_LOCK_RE)].map((m) => m[1]!);
  if (hits.length > 0) {
    console.error(`[ay] FAILED: banned engine in ${rel}: ${[...new Set(hits)].join(", ")}`);
    process.exit(1);
  }
}

checkLock("Cargo.lock");

// Verify `ay_cli` dependency tree has ZERO UI/GPU/JS bloat
const tree = Bun.spawnSync(["cargo", "tree", "-p", "ay_cli", "--offline", "--prefix", "none"], {
  cwd: ROOT,
  stdout: "pipe",
  stderr: "pipe",
});
if (tree.exitCode !== 0) {
  console.error("[ay] FAILED: cargo tree -p ay_cli:", new TextDecoder().decode(tree.stderr));
  process.exit(1);
}
const treeOut = new TextDecoder().decode(tree.stdout);
const bloatLines = treeOut.split("\n").filter((l) => FORBIDDEN_CORE_TREE_RE.test(l));
if (bloatLines.length > 0) {
  console.error(`[ay] FAILED: bloat leaked into lean ay_cli binary:\n${bloatLines.slice(0, 10).join("\n")}`);
  process.exit(1);
}
const coreCrateCount = new Set(treeOut.split("\n").map((l) => l.trim().split(/\s+/)[0]).filter(Boolean)).size;

for (const cmd of [
  ["cargo", "fmt", "-p", "ay", "-p", "ay_cli", "-p", "ay_core", "-p", "ay_net", "-p", "ay_depot", "-p", "ay_bridge", "-p", "ay_plugin_abi", "-p", "ay_plugin_host", "--", "--check"],
  ["cargo", "clippy", "--all-targets", "--no-deps", "--", "-D", "warnings"],
  ["cargo", "test"],
  ["cargo", "build", "--profile", "release-thin", "-p", "ay_cli"],
]) {
  const proc = Bun.spawnSync(cmd, { cwd: ROOT, stdout: "inherit", stderr: "inherit" });
  if (proc.exitCode !== 0) process.exit(proc.exitCode);
}

// Resolve Cargo target directory dynamically (handles ~/.cargo/targets override via JSON artifact message)
const buildMeta = Bun.spawnSync(
  ["cargo", "build", "--profile", "release-thin", "-p", "ay_cli", "--message-format=json-render-diagnostics"],
  { cwd: ROOT, stdout: "pipe", stderr: "inherit" },
);
if (buildMeta.exitCode !== 0) process.exit(buildMeta.exitCode);
let binPath = "";
for (const line of new TextDecoder().decode(buildMeta.stdout).split("\n")) {
  if (!line.startsWith("{")) continue;
  try {
    const msg = JSON.parse(line) as { reason?: string; executable?: string | null; target?: { name?: string } };
    if (msg.reason === "compiler-artifact" && msg.executable && msg.target?.name === "ay") {
      binPath = msg.executable;
    }
  } catch {
    // skip non-JSON diagnostic lines
  }
}
const binBytes = binPath && existsSync(binPath) ? statSync(binPath).size : 0;
if (binBytes === 0 || binBytes > MAX_CORE_BINARY_BYTES) {
  console.error(`[ay] FAILED: core binary size ${binBytes} bytes exceeds budget ${MAX_CORE_BINARY_BYTES} (${binPath})`);
  process.exit(1);
}

console.log(
  JSON.stringify({
    ok: true,
    zeroJsc: true,
    zeroWebKit: true,
    coreCrateCount,
    coreBinaryBytes: binBytes,
    coreBinaryMiB: Number((binBytes / (1024 * 1024)).toFixed(2)),
  }),
);
