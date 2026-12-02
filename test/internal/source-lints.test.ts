import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { PILLAR_IDS, getAuiPillarsSummary } from "@aphrody/aui";

const ROOT = resolve(import.meta.dir, "..", "..");

function walk(
  dir: string,
  accept: (path: string) => boolean,
  skip = new Set(["node_modules", "target", ".cache", ".git"]),
): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (skip.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full, accept, skip));
    else if (accept(full)) out.push(full);
  }
  return out;
}

const read = (path: string) => readFileSync(path, "utf8");
const rel = (path: string) => relative(ROOT, path).replaceAll("\\", "/");

function crateDirs(prefix: string, parent: string): string[] {
  const base = resolve(ROOT, parent);
  return readdirSync(base)
    .filter(
      (name) =>
        name.startsWith(prefix) && existsSync(join(base, name, "Cargo.toml")),
    )
    .map((name) => join(base, name));
}

/** Source above the first `#[cfg(test)]`, with line comments removed. */
function productionRust(path: string): string {
  const src = read(path);
  const cut = src.indexOf("#[cfg(test)]");
  return (cut < 0 ? src : src.slice(0, cut))
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("//"))
    .join("\n");
}

describe("source lints", () => {
  test("zero JSC, WebKit, V8 and Skia engines in Cargo.lock", () => {
    const lock = read(resolve(ROOT, "Cargo.lock"));
    const banned =
      /^name = "(javascriptcore|javascriptcore-rs|webkit|webkit2gtk|jsc|bun_jsc|v8|rusty_v8|skia-safe|skia-bindings)"$/gm;
    expect([...lock.matchAll(banned)].map((m) => m[1])).toEqual([]);
  });

  test("single flat Cargo workspace: no nested [workspace] manifests", () => {
    const manifests = walk(ROOT, (p) => p.endsWith("Cargo.toml")).filter(
      (p) => rel(p) !== "Cargo.toml",
    );
    const nested = manifests
      .filter((p) => /^\[workspace\]/m.test(read(p)))
      .map(rel);
    expect(nested).toEqual([]);
  });

  test("no .unwrap() in production code of ay and aui crates", () => {
    const crates = [
      ...crateDirs("ay", "src"),
      ...crateDirs("ay_", "crates"),
      ...crateDirs("aui_", "crates"),
    ];
    const offenders: string[] = [];
    for (const dir of crates) {
      for (const file of walk(
        join(dir, "."),
        (p) => p.endsWith(".rs") && !/[\\/]tests?[\\/]/.test(p),
      )) {
        const lines = productionRust(file).split("\n");
        lines.forEach((line, i) => {
          if (line.includes(".unwrap()"))
            offenders.push(`${rel(file)}:${i + 1}`);
        });
      }
    }
    expect(offenders).toEqual([]);
  });

  test("every cdylib plugin denies unsafe_op_in_unsafe_fn and undocumented_unsafe_blocks", () => {
    const plugins = [
      "src/ay_boa",
      "src/ay_blitz",
      "src/ay_dioxus",
      "crates/ay_gpui",
      "crates/ay_egui",
      "crates/aui_abi",
    ];
    for (const dir of plugins) {
      const manifest = read(resolve(ROOT, dir, "Cargo.toml"));
      expect(manifest, dir).toContain('crate-type = ["cdylib", "rlib"]');
      expect(manifest, dir).toMatch(/unsafe_op_in_unsafe_fn = "deny"/);
      expect(manifest, dir).toMatch(/undocumented_unsafe_blocks = "deny"/);
      expect(manifest, dir).toMatch(/unwrap_used = "deny"/);
    }
  });

  test("no HTML or CSS portals in the edge worker", () => {
    const dir = resolve(ROOT, ".cloudflare/edge/src");
    expect(walk(dir, (p) => /\.(html?|css)$/.test(p)).map(rel)).toEqual([]);
    for (const file of walk(dir, (p) => p.endsWith(".ts"))) {
      expect(read(file), rel(file)).not.toMatch(/<!doctype html|<html[\s>]/i);
    }
  });

  test("tests avoid bare sleeps and public internet", () => {
    const files = walk(
      resolve(ROOT, "test"),
      (p) => p.endsWith(".test.ts") && !p.endsWith("source-lints.test.ts"),
    );
    for (const file of files) {
      const src = read(file);
      expect(src, rel(file)).not.toMatch(/Bun\.sleep\(|setTimeout\(/);
      expect(src, rel(file)).not.toMatch(
        /fetch\(\s*["'`]https?:\/\/(?!127\.0\.0\.1|localhost)/,
      );
    }
  });

  test("all six AUI pillars are live and queryable", () => {
    expect(PILLAR_IDS).toEqual([
      "impeccable",
      "phosphor",
      "hallmark",
      "ui-ux-pro-max",
      "modern-web-guidance",
      "claude-seo",
    ]);
    const summary = getAuiPillarsSummary();
    expect(summary.map((p) => p.id)).toEqual([...PILLAR_IDS]);
    for (const pillar of summary)
      expect(pillar.items, pillar.id).toBeGreaterThan(0);
  });
});
