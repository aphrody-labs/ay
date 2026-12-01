import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  getEcosystemSummary,
  loadEcosystemCatalog,
  paletteToCssVariables,
  parseCsv,
  recommendDesignTokens,
  searchEcosystem,
} from "@aphrody/aui/ecosystem";

const REPO_ROOT = resolve(import.meta.dir, "..");

describe("@aphrody/aui/ecosystem (6 merged repos + Bun conventions)", () => {
  test("parses RFC-4180 CSV with quoted commas and escaped quotes", () => {
    const rows = parseCsv('A,B,C\n1,"hello, world","say ""hi"""\n2,plain,ok\n');
    expect(rows).toEqual([
      { A: "1", B: "hello, world", C: 'say "hi"' },
      { A: "2", B: "plain", C: "ok" },
    ]);
  });

  test("indexes real live data from all 6 design/web/SEO/icon repos and Bun skills", () => {
    const summary = getEcosystemSummary(REPO_ROOT);
    expect(summary.sources.length).toBe(6);
    expect(summary.counts.palettes).toBeGreaterThanOrEqual(190);
    expect(summary.counts.styles).toBeGreaterThanOrEqual(50);
    expect(summary.counts.typography).toBeGreaterThanOrEqual(70);
    expect(summary.counts.uxGuidelines).toBeGreaterThanOrEqual(130);
    expect(summary.counts.icons).toBeGreaterThanOrEqual(100);
    expect(summary.counts.phosphorRecipes).toBeGreaterThanOrEqual(4);
    expect(summary.counts.impeccableRefs).toBeGreaterThanOrEqual(40);
    expect(summary.counts.hallmarkBriefs).toBeGreaterThanOrEqual(5);
    expect(summary.counts.webFeatures).toBeGreaterThanOrEqual(15);
    expect(summary.counts.skills).toBeGreaterThanOrEqual(55);
    expect(summary.counts.upstreamExamples).toBeGreaterThanOrEqual(250);
    expect(summary.counts.upstreamDocs).toBeGreaterThanOrEqual(40);
    expect(summary.counts.upstreamScripts).toBeGreaterThanOrEqual(10);
    expect(summary.counts.assembledThemes).toBeGreaterThanOrEqual(20);
    expect(summary.counts.assembledUiIcons).toBeGreaterThanOrEqual(1800);
    expect(summary.counts.docsIcons).toBeGreaterThanOrEqual(16);
    expect(summary.counts.docsImages).toBeGreaterThanOrEqual(25);
    expect(summary.counts.docsLogos).toBeGreaterThanOrEqual(4);
    expect(summary.counts.docsSnippets).toBeGreaterThanOrEqual(16);
    expect(summary.counts.lintRuleDocs).toBeGreaterThanOrEqual(1000);
    expect(summary.counts.assembledLocales).toBeGreaterThanOrEqual(2);
    expect(summary.counts.shellCompletions).toBeGreaterThanOrEqual(4);
    expect(summary.skillCategories.seo).toBeGreaterThanOrEqual(25);
    expect(summary.skillCategories.bun).toBeGreaterThanOrEqual(6);
    expect(summary.skillCategories.graphics).toBeGreaterThanOrEqual(7);
  });

  test("searches across palettes, styles, icons, web features, impeccable, hallmark, and skills", () => {
    const fHits = searchEcosystem("fintech dashboard", { limit: 10, rootDir: REPO_ROOT });
    expect(fHits.length).toBeGreaterThan(0);
    expect(fHits.some((h) => h.kind === "palette")).toBe(true);

    const iconHits = searchEcosystem("arrow navigation", { kinds: ["icon"], limit: 5, rootDir: REPO_ROOT });
    expect(iconHits.length).toBeGreaterThan(0);
    expect(iconHits[0]!.summary).toContain("@phosphor-icons/react");

    const seoHits = searchEcosystem("sitemap schema", { kinds: ["skill"], limit: 5, rootDir: REPO_ROOT });
    expect(seoHits.some((h) => h.id.startsWith("seo-"))).toBe(true);

    const bunHits = searchEcosystem("bun_sys syscall", { kinds: ["skill"], limit: 5, rootDir: REPO_ROOT });
    expect(bunHits.some((h) => h.id.startsWith("bun-"))).toBe(true);

    const featHits = searchEcosystem("popover anchor", { kinds: ["web-feature"], limit: 5, rootDir: REPO_ROOT });
    expect(featHits.length).toBeGreaterThan(0);

    const wgpuEx = searchEcosystem("wgpu boids", { kinds: ["upstream-example"], limit: 5, rootDir: REPO_ROOT });
    expect(wgpuEx.length).toBeGreaterThan(0);

    const winitEx = searchEcosystem("winit application", { kinds: ["upstream-example"], limit: 5, rootDir: REPO_ROOT });
    expect(winitEx.length).toBeGreaterThan(0);
  });

  test("synthesizes WCAG CSS custom properties and full recommendation bundle", () => {
    const rec = recommendDesignTokens("financial analytics dashboard", REPO_ROOT);
    expect(rec.palette).not.toBeNull();
    expect(rec.style).not.toBeNull();
    expect(rec.typography).not.toBeNull();
    expect(rec.icons.length).toBeGreaterThan(0);
    expect(rec.uxGuidelines.length).toBeGreaterThan(0);
    expect(rec.seoSkills.length).toBeGreaterThan(0);
    expect(rec.cssVariablesBlock).toContain(":root {");
    expect(rec.cssVariablesBlock).toContain("--ay-primary:");
    expect(rec.cssVariablesBlock).toContain("--ay-on-primary:");

    const catalog = loadEcosystemCatalog(REPO_ROOT);
    const css = paletteToCssVariables(catalog.palettes[0]!);
    expect(css).toContain("--ay-background:");
  });

  test("CLI scripts/ecosystem.ts emits valid JSON (draining pipes concurrently per Bun REVIEW.md)", async () => {
    const proc = Bun.spawn({
      cmd: [process.execPath, "scripts/ecosystem.ts", "search", "popover", "--kind=web-feature", "--limit=3"],
      cwd: REPO_ROOT,
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(stderr).toBe("");
    const parsed = JSON.parse(stdout) as { query: string; count: number; hits: Array<{ id: string }> };
    expect(parsed.query).toBe("popover");
    expect(parsed.count).toBeGreaterThan(0);
    expect(parsed.hits.some((h) => h.id === "popover")).toBe(true);
    expect(exitCode).toBe(0);
  });

  test("real upstream Bun docs + packages/bun-types/scripts/build.ts + src/codegen/generate-lint-docs.ts build end-to-end", async () => {
    const docsJson = JSON.parse(readFileSync(join(REPO_ROOT, "docs/docs.json"), "utf8")) as {
      theme: string;
      navigation: { tabs: unknown[] };
    };
    expect(docsJson.theme).toBe("aspen");
    expect(docsJson.navigation.tabs.length).toBeGreaterThanOrEqual(10);

    const outDir = mkdtempSync(join(tmpdir(), "ay-bun-types-"));
    const lintOut = join(outDir, "lint-docs.txt");
    try {
      const btProc = Bun.spawn({
        cmd: [process.execPath, "packages/bun-types/scripts/build.ts", outDir],
        cwd: REPO_ROOT,
        stdout: "pipe",
        stderr: "pipe",
      });
      const [, btStderr, btCode] = await Promise.all([
        new Response(btProc.stdout).text(),
        new Response(btProc.stderr).text(),
        btProc.exited,
      ]);
      expect(btStderr).toBe("");
      expect(btCode).toBe(0);
      expect(existsSync(join(outDir, "CLAUDE.md"))).toBe(true);
      expect(existsSync(join(outDir, "docs/index.mdx"))).toBe(true);
      expect(existsSync(join(outDir, "docs/runtime/check.mdx"))).toBe(true);

      const lintProc = Bun.spawn({
        cmd: [process.execPath, "src/codegen/generate-lint-docs.ts", "docs/lint/rules", lintOut],
        cwd: REPO_ROOT,
        stdout: "pipe",
        stderr: "pipe",
      });
      const [, lintStderr, lintCode] = await Promise.all([
        new Response(lintProc.stdout).text(),
        new Response(lintProc.stderr).text(),
        lintProc.exited,
      ]);
      expect(lintStderr).toBe("");
      expect(lintCode).toBe(0);
      const packed = readFileSync(lintOut);
      let ruleCount = 0;
      for (const byte of packed) if (byte === 0) ruleCount++;
      expect(ruleCount).toBeGreaterThanOrEqual(1000);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
