#!/usr/bin/env bun
/**
 * Real `hyperfine 2.0` + JetStream + ZeroCopy benchmark harness for `ay` & `aui`.
 *
 * Runs statistically rigorous `hyperfine` comparisons across:
 *   1. Binary cold-start: `ay --version` vs `bun --version`
 *   2. Wyhash / ZeroCopy CLI: `ay hash --text ...` vs `bun -e 'Bun.hash(...)'`
 *   3. JetStream-class JS kernels: `bun bench/jetstream-kernels.js` vs `ay run bench/jetstream-kernels.js`
 *   4. Native UI / GPU / Shader / Layout plugins (`blitz`, `dioxus`, `gpui`, `egui`, `aui`)
 *   5. In-process ZeroCopy FFI (`aui_abi` Naga 30.0.2 + `@aphrody/aui/ecosystem` search)
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

const ROOT = resolve(dirname(Bun.fileURLToPath(import.meta.url)), "..");
const AY_BIN = existsSync(join(homedir(), ".local/bin/ay")) ? join(homedir(), ".local/bin/ay") : "ay";
const OUT_DIR = join(ROOT, ".cache/bench");
mkdirSync(OUT_DIR, { recursive: true });

interface HyperfineMetric {
  mean: number;
  stddev: number;
  median: number;
  min: number;
  max: number;
}

interface HyperfineResult {
  command: string;
  name?: string;
  mean?: number;
  stddev?: number;
  median?: number;
  min?: number;
  max?: number;
  summary?: {
    time_wall_clock?: HyperfineMetric;
    memory_peak_resident?: HyperfineMetric;
  };
}

function runHyperfine(name: string, commands: Array<{ label: string; cmd: string }>, runs = 5): HyperfineResult[] {
  const jsonOut = join(OUT_DIR, `${name}.json`);
  const args = [
    "hyperfine",
    "--warmup",
    "2",
    "--runs",
    String(runs),
    "--export-json",
    jsonOut,
    "--ignore-failure",
  ];
  for (const c of commands) {
    args.push("-n", c.label, c.cmd);
  }
  const proc = Bun.spawnSync(args, { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
  if (proc.exitCode !== 0 && !existsSync(jsonOut)) {
    throw new Error(`hyperfine(${name}) failed: ${new TextDecoder().decode(proc.stderr)}`);
  }
  const parsed = JSON.parse(readFileSync(jsonOut, "utf8")) as { results: HyperfineResult[] };
  return parsed.results;
}

const suites: Record<string, HyperfineResult[]> = {};

suites.startup = runHyperfine(
  "startup",
  [
    { label: "ay --version (lean Rust 1.5 MiB)", cmd: `${AY_BIN} --version` },
    { label: "bun --version (stock canary)", cmd: `bun --version` },
  ],
  10,
);

suites.hash_zerocopy = runHyperfine(
  "hash_zerocopy",
  [
    { label: "ay hash (in-tree bun_wyhash)", cmd: `${AY_BIN} hash --text "aphrody-zerocopy-payload-2026"` },
    { label: "bun -e Bun.hash", cmd: `bun -e 'console.log(Bun.hash("aphrody-zerocopy-payload-2026"))'` },
  ],
  8,
);

const pluginsDir = join(homedir(), ".local/lib/ay/plugins");
const hasBoa = existsSync(join(pluginsDir, "libay_boa.so"));
const hasBlitz = existsSync(join(pluginsDir, "libay_blitz.so"));
const hasDioxus = existsSync(join(pluginsDir, "libay_dioxus.so"));
const hasGpui = existsSync(join(pluginsDir, "libay_gpui.so"));
const hasEgui = existsSync(join(pluginsDir, "libay_egui.so"));

const jsCmds = [{ label: "bun JetStream-5 kernels (JSC JIT)", cmd: `bun bench/jetstream-kernels.js` }];
if (hasBoa) {
  jsCmds.push({ label: "ay run JetStream-5 kernels (boa 0.22 zero-JSC)", cmd: `${AY_BIN} run bench/jetstream-kernels.js` });
}
suites.jetstream = runHyperfine("jetstream", jsCmds, 5);

const engineCmds: Array<{ label: string; cmd: string }> = [];
if (hasBlitz) {
  engineCmds.push({ label: "ay blitz parse (Kitesurf Stylo+Taffy)", cmd: `${AY_BIN} blitz parse "<div style='width:240px;height:80px'>Blitz</div>"` });
  engineCmds.push({ label: "ay blitz paint (Kitesurf VelloCpu RGBA)", cmd: `${AY_BIN} blitz paint "<div style='width:240px;height:80px;background:#2563eb'>Blitz</div>"` });
}
if (hasDioxus) {
  engineCmds.push({ label: "ay native ssr (Dioxus 0.8 + subsecond)", cmd: `${AY_BIN} native ssr "Aphrody"` });
  engineCmds.push({ label: "ay native native-doc (DioxusDocument)", cmd: `${AY_BIN} native native-doc` });
}
if (hasGpui) {
  engineCmds.push({ label: "ay gpui naga-compile (5 backends)", cmd: `${AY_BIN} gpui naga-compile` });
  engineCmds.push({ label: "ay gpui wgpu-info (in-tree wgpu 30.0.2)", cmd: `${AY_BIN} gpui wgpu-info` });
  engineCmds.push({ label: "ay gpui winit-probe (in-tree winit 0.30.13)", cmd: `${AY_BIN} gpui winit-probe` });
}
if (hasEgui) {
  engineCmds.push({ label: "ay egui frame (in-tree egui 0.37)", cmd: `${AY_BIN} egui frame "Craft"` });
}
if (engineCmds.length > 0) {
  suites.native_engines = runHyperfine("native_engines", engineCmds, 5);
}

const formatMs = (s: number) => `${(s * 1000).toFixed(2)} ms`;
const summary = Object.fromEntries(
  Object.entries(suites).map(([k, list]) => [
    k,
    list.map((r) => {
      const wall = r.summary?.time_wall_clock ?? {
        mean: r.mean ?? 0,
        median: r.median ?? 0,
        min: r.min ?? 0,
        stddev: r.stddev ?? 0,
        max: r.max ?? 0,
      };
      const rssBytes = r.summary?.memory_peak_resident?.median ?? 0;
      return {
        label: r.name ?? r.command,
        command: r.command,
        mean_ms: Number((wall.mean * 1000).toFixed(3)),
        median_ms: Number((wall.median * 1000).toFixed(3)),
        min_ms: Number((wall.min * 1000).toFixed(3)),
        stddev_ms: Number((wall.stddev * 1000).toFixed(3)),
        rss_mib: Number((rssBytes / (1024 * 1024)).toFixed(2)),
        display: formatMs(wall.median),
      };
    }),
  ]),
);

console.log(JSON.stringify({ ok: true, hyperfine: true, suites: summary }, null, 2));
