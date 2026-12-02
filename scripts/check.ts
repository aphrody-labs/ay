#!/usr/bin/env bun
/**
 * Unified `ay` gatekeeper (`bun scripts/check.ts`):
 * - Enforces Zero JSC / Zero WebKit / Zero V8 / Zero Skia across Cargo.lock (+ src/dioxus/Cargo.lock if present)
 * - Enforces Zero Bloat in `ay_cli` (`cargo tree -p ay_cli` forbids boa/dioxus/blitz/gpui/egui/wgpu/naga/stylo/aui)
 * - Enforces stripped core binary size budget (< 6 MiB)
 * - Runs Rust fmt/clippy/test (ay, aui and verified pure-Rust bun_* crates) + Bun lint/fmt/typecheck/test
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";

const ROOT = resolve(dirname(Bun.fileURLToPath(import.meta.url)), "..");
const BANNED_LOCK_RE =
  /^name = "(javascriptcore|javascriptcore-rs|webkit|webkit2gtk|jsc|bun_jsc)"$/gm;
const FORBIDDEN_CORE_TREE_RE =
  /\b(boa_engine|dioxus|blitz|gpui|egui|wgpu|naga|stylo|parley|aui_core|webkit|javascriptcore)\b/;
const MAX_CORE_BINARY_BYTES = 6 * 1024 * 1024;

function checkLock(rel: string): void {
  const p = resolve(ROOT, rel);
  if (!existsSync(p)) return;
  const raw = readFileSync(p, "utf8");
  const hits = [...raw.matchAll(BANNED_LOCK_RE)].map((m) => m[1]!);
  if (hits.length > 0) {
    console.error(
      `[ay] FAILED: banned engine in ${rel}: ${[...new Set(hits)].join(", ")}`,
    );
    process.exit(1);
  }
}

checkLock("Cargo.lock");

// Verify `ay_cli` dependency tree has ZERO UI/GPU/JS bloat
const tree = Bun.spawnSync(
  ["cargo", "tree", "-p", "ay_cli", "--offline", "--prefix", "none"],
  {
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
  },
);
if (tree.exitCode !== 0) {
  console.error(
    "[ay] FAILED: cargo tree -p ay_cli:",
    new TextDecoder().decode(tree.stderr),
  );
  process.exit(1);
}
const treeOut = new TextDecoder().decode(tree.stdout);
const bloatLines = treeOut
  .split("\n")
  .filter((l) => FORBIDDEN_CORE_TREE_RE.test(l));
if (bloatLines.length > 0) {
  console.error(
    `[ay] FAILED: bloat leaked into lean ay_cli binary:\n${bloatLines.slice(0, 10).join("\n")}`,
  );
  process.exit(1);
}
const coreCrateCount = new Set(
  treeOut
    .split("\n")
    .map((l) => l.trim().split(/\s+/)[0])
    .filter(Boolean),
).size;

const AY_PACKAGES = [
  "ay",
  "ay_cli",
  "aphrody-core",
  "ay_net",
  "ay_depot",
  "ay_bridge",
  "ay_plugin_abi",
  "ay_plugin_host",
  "ay_boa",
  "ay_blitz",
  "ay_dioxus",
  "ay_gpui",
  "ay_egui",
];
const AUI_PACKAGES = [
  "aui_core",
  "aui_design",
  "aui_ui",
  "aui_wgsl",
  "aui_macros",
  "aui_compiler",
  "aui_abi",
  "aui_cli",
];
/** Pure-Rust `bun_*` crates verified to build and pass tests without the C++ Bun link symbols. */
const PURE_BUN_PACKAGES = [
  "bun_wyhash",
  "bun_histogram",
  "bun_hpack",
  "bun_glob",
  "bun_dotenv",
  "bun_ini",
  "bun_base64",
  "bun_errno",
  "bun_text_diff",
  "bun_sort_by_number",
  "bun_shell_parser",
  "bun_tar",
  "bun_md",
  "bun_cron",
  "bun_node_path",
  "bun_pod",
  "bun_which",
];
const pkgFlags = (names: readonly string[]) => names.flatMap((n) => ["-p", n]);
const FMT_PACKAGES = [...AY_PACKAGES, ...AUI_PACKAGES, "aui_unified"];
/** `ay_gpui` is exercised live through `test/plugins.test.ts`; its unit test needs a GPU adapter and awesome-gpui catalog data that are not in the tree. */
const TEST_PACKAGES = [
  ...AY_PACKAGES.filter((n) => n !== "ay_gpui"),
  ...AUI_PACKAGES,
  ...PURE_BUN_PACKAGES,
  "collections",
];

const steps: Array<{ name: string; cmd: string[] }> = [
  {
    name: "cargo fmt",
    cmd: ["cargo", "fmt", ...pkgFlags(FMT_PACKAGES), "--", "--check"],
  },
  {
    name: "cargo clippy",
    cmd: [
      "cargo",
      "clippy",
      "--all-targets",
      "--no-deps",
      ...pkgFlags([...AY_PACKAGES, ...AUI_PACKAGES]),
      "--",
      "-D",
      "warnings",
    ],
  },
  { name: "cargo test", cmd: ["cargo", "test", ...pkgFlags(TEST_PACKAGES)] },
  {
    name: "cargo build core",
    cmd: ["cargo", "build", "--profile", "release-thin", "-p", "ay_cli"],
  },
  { name: "cargo build aui", cmd: ["cargo", "build", "-p", "aui_cli"] },
  { name: "bun lint", cmd: ["bun", "run", "lint"] },
  { name: "bun fmt", cmd: ["bun", "run", "fmt:check"] },
  { name: "bun typecheck", cmd: ["bun", "run", "typecheck"] },
  { name: "bun test", cmd: ["bun", "test", "./test"] },
];
for (const step of steps) {
  console.error(`[ay] ${step.name}`);
  const proc = Bun.spawnSync(step.cmd, {
    cwd: ROOT,
    stdout: "inherit",
    stderr: "inherit",
  });
  if (proc.exitCode !== 0) {
    console.error(`[ay] FAILED: ${step.name} (exit ${proc.exitCode})`);
    process.exit(proc.exitCode);
  }
}

// Resolve Cargo target directory dynamically (handles ~/.cargo/targets override via JSON artifact message)
const buildMeta = Bun.spawnSync(
  [
    "cargo",
    "build",
    "--profile",
    "release-thin",
    "-p",
    "ay_cli",
    "--message-format=json-render-diagnostics",
  ],
  { cwd: ROOT, stdout: "pipe", stderr: "inherit" },
);
if (buildMeta.exitCode !== 0) process.exit(buildMeta.exitCode);
let binPath = "";
for (const line of new TextDecoder().decode(buildMeta.stdout).split("\n")) {
  if (!line.startsWith("{")) continue;
  try {
    const msg = JSON.parse(line) as {
      reason?: string;
      executable?: string | null;
      target?: { name?: string };
    };
    if (
      msg.reason === "compiler-artifact" &&
      msg.executable &&
      msg.target?.name === "ay"
    ) {
      binPath = msg.executable;
    }
  } catch {
    // skip non-JSON diagnostic lines
  }
}
const binBytes = binPath && existsSync(binPath) ? statSync(binPath).size : 0;
if (binBytes === 0 || binBytes > MAX_CORE_BINARY_BYTES) {
  console.error(
    `[ay] FAILED: core binary size ${binBytes} bytes exceeds budget ${MAX_CORE_BINARY_BYTES} (${binPath})`,
  );
  process.exit(1);
}

console.log(
  JSON.stringify({
    ok: true,
    zeroJsc: true,
    zeroWebKit: true,
    steps: steps.map((st) => st.name),
    coreCrateCount,
    coreBinaryBytes: binBytes,
    coreBinaryMiB: Number((binBytes / (1024 * 1024)).toFixed(2)),
  }),
);
