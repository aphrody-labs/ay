#!/usr/bin/env bun
/**
 * Cloudflare Kitesurf Vendor Patch Materializer for `ay` (`bun scripts/vendor-patches.ts`).
 *
 * Ported from `cloudflare/kitesurf` (`scripts/get-patched-vendor-crates.mjs`) to native Bun TS.
 * Materializes exact crates.io sources for `taffy`, `parley`, `parley_engine`, `stylo`, `selectors`,
 * `anyrender`, `anyrender_vello_cpu`, `vello_common`, `vello_cpu`, and `usvg` into
 * `.cache/vendor-patched/<name>-<version>` and applies every Kitesurf patch series cleanly via `git am`,
 * wired into root `Cargo.toml` `[patch.crates-io]`.
 */
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const ROOT = resolve(dirname(Bun.fileURLToPath(import.meta.url)), "..");
const PATCH_DIR = resolve(ROOT, "patches/kitesurf/scripts/patches");
const OUT_ROOT = resolve(ROOT, ".cache/vendor-patched");

export const KITESURF_CRATES: ReadonlyArray<{ name: string; version: string }> =
  [
    { name: "taffy", version: "0.16.0" },
    { name: "parley", version: "0.13.0" },
    { name: "parley_engine", version: "0.13.0" },
    { name: "stylo", version: "0.24.0" },
    { name: "selectors", version: "0.43.0" },
    { name: "anyrender", version: "0.15.1" },
    { name: "anyrender_vello_cpu", version: "0.19.0" },
    { name: "vello_common", version: "0.4.0" },
    { name: "vello_cpu", version: "0.4.0" },
    { name: "usvg", version: "0.50.0" },
  ];

const NULL_DEVICE = process.platform === "win32" ? "NUL" : "/dev/null";
const GIT_ENV: Record<string, string> = {
  ...process.env,
  GIT_CONFIG_GLOBAL: NULL_DEVICE,
  GIT_CONFIG_SYSTEM: NULL_DEVICE,
  GIT_AUTHOR_NAME: "kitesurf-vendor",
  GIT_AUTHOR_EMAIL: "vendor@kitesurf.invalid",
  GIT_AUTHOR_DATE: "2000-01-01T00:00:00 +0000",
  GIT_COMMITTER_NAME: "kitesurf-vendor",
  GIT_COMMITTER_EMAIL: "vendor@kitesurf.invalid",
  GIT_COMMITTER_DATE: "2000-01-01T00:00:00 +0000",
};

function runGit(args: string[], cwd: string): void {
  const r = Bun.spawnSync(["git", ...args], {
    cwd,
    env: GIT_ENV,
    stdout: "pipe",
    stderr: "pipe",
  });
  if (r.exitCode !== 0) {
    throw new Error(
      `git ${args.join(" ")} failed in ${cwd}: ${new TextDecoder().decode(r.stderr)}`,
    );
  }
}

function findRegistrySource(crateName: string, version: string): string {
  const cargoHome = resolve(
    process.env.CARGO_HOME ?? resolve(homedir(), ".cargo"),
  );
  const srcRoot = resolve(cargoHome, "registry/src");
  const lookup = (): string | null => {
    if (!existsSync(srcRoot)) return null;
    for (const idx of readdirSync(srcRoot)) {
      if (!idx.startsWith("index.crates.io-")) continue;
      const cand = resolve(srcRoot, idx, `${crateName}-${version}`);
      if (existsSync(cand)) return cand;
    }
    return null;
  };
  const first = lookup();
  if (first) return first;

  // Fetch exact crate into cargo registry cache via `cargo info`
  const r = Bun.spawnSync(
    ["cargo", "info", "--registry", "crates-io", `${crateName}@${version}`],
    {
      cwd: ROOT,
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const second = lookup();
  if (second) return second;

  // Fallback: download .crate tarball directly from static.crates.io and extract into cargo cache
  const cacheDir = resolve(OUT_ROOT, "_dl");
  mkdirSync(cacheDir, { recursive: true });
  const tgz = resolve(cacheDir, `${crateName}-${version}.crate`);
  const url = `https://static.crates.io/crates/${crateName}/${crateName}-${version}.crate`;
  const dl = Bun.spawnSync(["curl", "-fsSL", url, "-o", tgz], {
    stdout: "pipe",
    stderr: "pipe",
  });
  if (dl.exitCode !== 0) {
    throw new Error(`failed to fetch ${url} (cargo info rc=${r.exitCode})`);
  }
  const untarDir = resolve(cacheDir, "unpacked");
  mkdirSync(untarDir, { recursive: true });
  const tx = Bun.spawnSync(["tar", "-xzf", tgz, "-C", untarDir], {
    stdout: "pipe",
    stderr: "pipe",
  });
  if (tx.exitCode !== 0) {
    throw new Error(
      `failed to unpack ${tgz}: ${new TextDecoder().decode(tx.stderr)}`,
    );
  }
  const unpacked = resolve(untarDir, `${crateName}-${version}`);
  if (!existsSync(unpacked)) {
    throw new Error(`unpacked dir missing: ${unpacked}`);
  }
  return unpacked;
}

function listPatches(name: string, version: string): string[] {
  const dir = resolve(PATCH_DIR, `${name}-${version}`);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".patch"))
    .sort()
    .map((f) => resolve(dir, f));
}

function seriesSha8(patchFiles: string[]): string {
  const h = createHash("sha256");
  h.update("ay-kitesurf-v2\0");
  for (const p of patchFiles) {
    h.update(basename(p));
    h.update("\0");
    h.update(readFileSync(p));
    h.update("\0");
  }
  return h.digest("hex").slice(0, 8);
}

function materializeOne(
  name: string,
  version: string,
): {
  name: string;
  version: string;
  patches: number;
  status: string;
  path: string;
} {
  const patchFiles = listPatches(name, version);
  const outDir = resolve(OUT_ROOT, `${name}-${version}`);
  const stampFile = resolve(outDir, ".patch-sha8");
  const expectedSha = seriesSha8(patchFiles);

  if (
    existsSync(stampFile) &&
    readFileSync(stampFile, "utf8").trim() === expectedSha
  ) {
    return {
      name,
      version,
      patches: patchFiles.length,
      status: "cached",
      path: outDir,
    };
  }

  const regSrc = findRegistrySource(name, version);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(dirname(outDir), { recursive: true });
  cpSync(regSrc, outDir, { recursive: true });
  if (process.platform !== "win32") {
    Bun.spawnSync(["chmod", "-R", "u+w", outDir]);
  }

  const manifestPath = join(outDir, "Cargo.toml");
  let manifest = readFileSync(manifestPath, "utf8");
  if (name === "anyrender_vello_cpu") {
    // Drop unused optional `pixels_window_renderer` (`pixels 0.17` -> `wgpu 29.0.4`);
    // `ay` uses `softbuffer_window_renderer` + unified `wgpu 30.0.2`.
    manifest = manifest
      .replace(/^ {4}"pixels_window_renderer",\n/gm, "")
      .replace(/^ {4}"pixels_window_renderer\?\/log_frame_times",\n/gm, "")
      .replace(
        /^pixels_window_renderer = \["dep:pixels_window_renderer"\]\n/gm,
        "",
      )
      .replace(
        /\n\[dependencies\.pixels_window_renderer\]\nversion = "[^"]+"\noptional = true\n/gm,
        "\n",
      );
  }
  if (!/^\[workspace\]/m.test(manifest)) {
    manifest = `${manifest}\n[workspace]\n`;
  }
  writeFileSync(manifestPath, manifest);

  runGit(["init", "-q", "-b", "main"], outDir);
  writeFileSync(join(outDir, ".git/info/exclude"), ".patch-sha8\n");
  runGit(["add", "-A"], outDir);
  runGit(["commit", "-q", "-m", `pristine ${name}-${version}`], outDir);
  if (patchFiles.length > 0) {
    runGit(["am", "--whitespace=nowarn", ...patchFiles], outDir);
  }
  writeFileSync(stampFile, `${expectedSha}\n`);
  return {
    name,
    version,
    patches: patchFiles.length,
    status: "applied",
    path: outDir,
  };
}

if (import.meta.main) {
  const results = KITESURF_CRATES.map((c) => materializeOne(c.name, c.version));
  const totalPatches = results.reduce((acc, r) => acc + r.patches, 0);
  console.log(
    JSON.stringify(
      { ok: true, crates: results.length, totalPatches, results },
      null,
      2,
    ),
  );
}
