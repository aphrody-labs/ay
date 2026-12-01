import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

export interface DesignPalette {
  id: number;
  productType: string;
  primary: string;
  onPrimary: string;
  secondary: string;
  onSecondary: string;
  accent: string;
  onAccent: string;
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  muted: string;
  mutedForeground: string;
  border: string;
  destructive: string;
  onDestructive: string;
  ring: string;
  notes: string;
}

export interface DesignStyle {
  id: number;
  name: string;
  category: string;
  keywords: string;
  bestFor: string;
  notFor: string;
  cssVariables: string;
  checklist: string;
  slug: string;
  status: string;
}

export interface TypographyPairing {
  id: number;
  name: string;
  category: string;
  headingFont: string;
  bodyFont: string;
  keywords: string;
  bestFor: string;
  googleFontsUrl: string;
  cssImport: string;
  tailwindConfig: string;
  notes: string;
}

export interface UxGuideline {
  id: number;
  category: string;
  issue: string;
  platform: string;
  description: string;
  doRule: string;
  dontRule: string;
  severity: string;
}

export interface PhosphorIconEntry {
  id: number;
  category: string;
  iconName: string;
  keywords: string;
  library: string;
  importCode: string;
  usage: string;
  bestFor: string;
  semanticRole: string;
}

export interface ImpeccableReference {
  id: string;
  title: string;
  path: string;
  excerpt: string;
}

export interface HallmarkBrief {
  id: string;
  name: string;
  brief: string;
  scope: string;
  notes: string;
}

export interface WebGuidanceFeature {
  id: string;
  title: string;
  path: string;
  excerpt: string;
}

export interface SkillEntry {
  name: string;
  description: string;
  category: "seo" | "design" | "web" | "bun" | "graphics" | "other";
  path: string;
}

export interface UpstreamAssetEntry {
  repo: string;
  kind: "example" | "doc" | "script";
  name: string;
  path: string;
}

export interface EcosystemManifestSource {
  name: string;
  url: string;
  sha: string;
}

export interface EcosystemCatalog {
  rootDir: string;
  sources: EcosystemManifestSource[];
  palettes: DesignPalette[];
  styles: DesignStyle[];
  typography: TypographyPairing[];
  uxGuidelines: UxGuideline[];
  icons: PhosphorIconEntry[];
  phosphorRecipes: string[];
  impeccableRefs: ImpeccableReference[];
  hallmarkBriefs: HallmarkBrief[];
  webFeatures: WebGuidanceFeature[];
  skills: SkillEntry[];
  upstreamExamples: UpstreamAssetEntry[];
  upstreamDocs: UpstreamAssetEntry[];
  upstreamScripts: UpstreamAssetEntry[];
}

export interface EcosystemSearchHit {
  kind:
    | "palette"
    | "style"
    | "typography"
    | "ux-guideline"
    | "icon"
    | "impeccable"
    | "hallmark"
    | "web-feature"
    | "skill"
    | "upstream-example"
    | "upstream-doc"
    | "upstream-script";
  id: string;
  title: string;
  summary: string;
  score: number;
  source: string;
}

export interface RecommendedDesignSystem {
  query: string;
  palette: DesignPalette | null;
  style: DesignStyle | null;
  typography: TypographyPairing | null;
  icons: PhosphorIconEntry[];
  uxGuidelines: UxGuideline[];
  impeccableRefs: ImpeccableReference[];
  webFeatures: WebGuidanceFeature[];
  seoSkills: SkillEntry[];
  cssVariablesBlock: string;
}

const DEFAULT_ROOT = resolve(dirname(Bun.fileURLToPath(import.meta.url)), "../../..");

/** RFC-4180 CSV parser supporting quoted fields, embedded newlines, and escaped `""`. */
export function parseCsv(content: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];
    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length < 2) return [];
  const headerRow = rows[0];
  if (!headerRow) return [];
  const headers = headerRow.map((h) => h.trim());
  const out: Array<Record<string, string>> = [];
  for (let r = 1; r < rows.length; r += 1) {
    const cols = rows[r];
    if (!cols || (cols.length === 1 && (cols[0] ?? "").trim() === "")) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      if (key !== undefined) {
        obj[key] = (cols[c] ?? "").trim();
      }
    }
    out.push(obj);
  }
  return out;
}

function readCsvFile(filePath: string): Array<Record<string, string>> {
  if (!existsSync(filePath)) return [];
  return parseCsv(readFileSync(filePath, "utf8"));
}

function extractTitleAndExcerpt(md: string, fallback: string): { title: string; excerpt: string } {
  const lines = md.split(/\r?\n/);
  let title = fallback;
  let inFrontmatter = false;
  const bodyLines: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = (lines[i] ?? "").trim();
    if (i === 0 && line === "---") {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (line === "---") {
        inFrontmatter = false;
      } else if (line.startsWith("title:")) {
        title = line.slice("title:".length).trim().replace(/^["']|["']$/g, "");
      }
      continue;
    }
    if (title === fallback && line.startsWith("# ")) {
      title = line.slice(2).trim();
      continue;
    }
    if (line.length > 0 && !line.startsWith("#") && !line.startsWith("```")) {
      bodyLines.push(line);
      if (bodyLines.join(" ").length >= 180) break;
    }
  }
  return { title, excerpt: bodyLines.join(" ").slice(0, 220) };
}

function parseSkillFrontmatter(md: string, fallbackName: string): { name: string; description: string } {
  const fmMatch = md.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const block = fmMatch?.[1];
  if (!block) return { name: fallbackName, description: "" };
  const nameMatch = block.match(/^name:\s*(.+)$/m);
  const descMatch = block.match(/^description:\s*(.+)$/m);
  return {
    name: nameMatch?.[1] ? nameMatch[1].trim().replace(/^["']|["']$/g, "") : fallbackName,
    description: descMatch?.[1] ? descMatch[1].trim().replace(/^["']|["']$/g, "") : "",
  };
}

function classifySkill(name: string): SkillEntry["category"] {
  if (name.startsWith("seo")) return "seo";
  if (name.startsWith("bun-")) return "bun";
  if (
    name === "wgpu-naga-winit" ||
    name === "gpui-kit" ||
    name === "gpui-kit-design-guides" ||
    name === "awesome-gpui-projects" ||
    name === "open-studio-native" ||
    name === "aaa-engine" ||
    name === "upstream-showcases"
  ) {
    return "graphics";
  }
  if (
    name === "impeccable" ||
    name === "hallmark" ||
    name === "ui-ux-pro-max" ||
    name === "design" ||
    name === "design-system" ||
    name === "ui-styling" ||
    name === "brand" ||
    name === "banner-design" ||
    name === "slides"
  ) {
    return "design";
  }
  if (name === "modern-web-guidance" || name === "web-baseline" || name === "chrome-extensions") {
    return "web";
  }
  return "other";
}

function collectUpstreamAssets(
  rootDir: string,
  relBase: string,
  kind: UpstreamAssetEntry["kind"],
): UpstreamAssetEntry[] {
  const base = join(rootDir, relBase);
  if (!existsSync(base)) return [];
  const entries: UpstreamAssetEntry[] = [];
  const walk = (dir: string, repo: string): void => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full, repo);
      } else if (ent.isFile() && ent.name !== "MANIFEST.json") {
        const rel = full.slice(rootDir.length + 1).replaceAll("\\", "/");
        entries.push({ repo, kind, name: ent.name, path: rel });
      }
    }
  };
  for (const repoEnt of readdirSync(base, { withFileTypes: true })) {
    if (repoEnt.isDirectory()) {
      walk(join(base, repoEnt.name), repoEnt.name);
    }
  }
  return entries.sort((a, b) => a.path.localeCompare(b.path));
}

const catalogCache = new Map<string, EcosystemCatalog>();

export function loadEcosystemCatalog(rootDir: string = DEFAULT_ROOT): EcosystemCatalog {
  const resolvedRoot = resolve(rootDir);
  const cached = catalogCache.get(resolvedRoot);
  if (cached) return cached;

  const manifestPath = join(resolvedRoot, "docs/design-specs/MANIFEST.json");
  let sources: EcosystemManifestSource[] = [];
  if (existsSync(manifestPath)) {
    const parsed = JSON.parse(readFileSync(manifestPath, "utf8")) as { sources?: EcosystemManifestSource[] };
    sources = parsed.sources ?? [];
  }

  const dataDir = join(resolvedRoot, "packages/ui-ux-pro-max/cli/assets/data");

  const palettes: DesignPalette[] = readCsvFile(join(dataDir, "colors.csv")).map((r) => ({
    id: Number(r.No || 0),
    productType: r["Product Type"] || "",
    primary: r.Primary || "",
    onPrimary: r["On Primary"] || "",
    secondary: r.Secondary || "",
    onSecondary: r["On Secondary"] || "",
    accent: r.Accent || "",
    onAccent: r["On Accent"] || "",
    background: r.Background || "",
    foreground: r.Foreground || "",
    card: r.Card || "",
    cardForeground: r["Card Foreground"] || "",
    muted: r.Muted || "",
    mutedForeground: r["Muted Foreground"] || "",
    border: r.Border || "",
    destructive: r.Destructive || "",
    onDestructive: r["On Destructive"] || "",
    ring: r.Ring || "",
    notes: r.Notes || "",
  }));

  const styles: DesignStyle[] = readCsvFile(join(dataDir, "styles.csv")).map((r) => ({
    id: Number(r.STT || r.No || 0),
    name: r["Style Category"] || "",
    category: r.Type || "",
    keywords: r.Keywords || "",
    bestFor: r["Best For"] || "",
    notFor: r["Do Not Use For"] || "",
    cssVariables: r["Design System Variables"] || "",
    checklist: r["Implementation Checklist"] || "",
    slug: r.Slug || "",
    status: r.Status || "active",
  }));

  const typography: TypographyPairing[] = readCsvFile(join(dataDir, "typography.csv")).map((r) => ({
    id: Number(r.No || 0),
    name: r["Font Pairing Name"] || "",
    category: r.Category || "",
    headingFont: r["Heading Font"] || "",
    bodyFont: r["Body Font"] || "",
    keywords: r["Mood/Style Keywords"] || "",
    bestFor: r["Best For"] || "",
    googleFontsUrl: r["Google Fonts URL"] || "",
    cssImport: r["CSS Import"] || "",
    tailwindConfig: r["Tailwind Config"] || "",
    notes: r.Notes || "",
  }));

  const uxGuidelines: UxGuideline[] = readCsvFile(join(dataDir, "ux-guidelines.csv")).map((r) => ({
    id: Number(r.No || 0),
    category: r.Category || "",
    issue: r.Issue || "",
    platform: r.Platform || "",
    description: r.Description || "",
    doRule: r.Do || "",
    dontRule: r["Don't"] || "",
    severity: r.Severity || "",
  }));

  const icons: PhosphorIconEntry[] = readCsvFile(join(dataDir, "icons.csv")).map((r) => ({
    id: Number(r.No || 0),
    category: r.Category || "",
    iconName: r["Icon Name"] || "",
    keywords: r.Keywords || "",
    library: r.Library || "Phosphor",
    importCode: r["Import Code"] || "",
    usage: r.Usage || "",
    bestFor: r["Best For"] || "",
    semanticRole: r["Semantic Role"] || "",
  }));

  const phosphorRecipeDir = join(resolvedRoot, "packages/phosphor-homepage/src/components/Recipes/items");
  const phosphorRecipes = existsSync(phosphorRecipeDir)
    ? readdirSync(phosphorRecipeDir)
        .filter((f) => f.endsWith(".tsx") && f !== "index.ts" && f !== "index.tsx")
        .map((f) => basename(f, ".tsx"))
        .sort()
    : [];

  const impeccableDir = join(resolvedRoot, "packages/impeccable/skill/reference");
  const impeccableRefs: ImpeccableReference[] = existsSync(impeccableDir)
    ? readdirSync(impeccableDir)
        .filter((f) => f.endsWith(".md"))
        .sort()
        .map((f) => {
          const fullPath = join(impeccableDir, f);
          const id = basename(f, ".md");
          const { title, excerpt } = extractTitleAndExcerpt(readFileSync(fullPath, "utf8"), id);
          return { id, title, path: `packages/impeccable/skill/reference/${f}`, excerpt };
        })
    : [];

  const hallmarkBriefsPath = join(resolvedRoot, "packages/hallmark/eval/briefs.json");
  let hallmarkBriefs: HallmarkBrief[] = [];
  if (existsSync(hallmarkBriefsPath)) {
    const raw = JSON.parse(readFileSync(hallmarkBriefsPath, "utf8")) as Array<{
      id: string;
      name: string;
      brief: string;
      expect?: { scope?: string; notes?: string };
    }>;
    hallmarkBriefs = raw.map((b) => ({
      id: b.id,
      name: b.name,
      brief: b.brief,
      scope: b.expect?.scope ?? "page",
      notes: b.expect?.notes ?? "",
    }));
  }

  const webFeaturesDir = join(resolvedRoot, "docs/design-specs/modern-web-guidance/features");
  const webFeatures: WebGuidanceFeature[] = existsSync(webFeaturesDir)
    ? readdirSync(webFeaturesDir)
        .filter((f) => f.endsWith(".md"))
        .sort()
        .map((f) => {
          const fullPath = join(webFeaturesDir, f);
          const id = basename(f, ".md");
          const { title, excerpt } = extractTitleAndExcerpt(readFileSync(fullPath, "utf8"), id);
          return { id, title, path: `docs/design-specs/modern-web-guidance/features/${f}`, excerpt };
        })
    : [];

  const skillsDir = join(resolvedRoot, ".agents/skills");
  const skills: SkillEntry[] = existsSync(skillsDir)
    ? readdirSync(skillsDir)
        .sort()
        .flatMap((dirName) => {
          const skillPath = join(skillsDir, dirName, "SKILL.md");
          if (!existsSync(skillPath)) return [];
          const { name, description } = parseSkillFrontmatter(readFileSync(skillPath, "utf8"), dirName);
          return [
            {
              name,
              description,
              category: classifySkill(dirName),
              path: `.agents/skills/${dirName}/SKILL.md`,
            },
          ];
        })
    : [];

  const upstreamExamples = collectUpstreamAssets(resolvedRoot, "examples/upstream", "example");
  const upstreamDocs = collectUpstreamAssets(resolvedRoot, "docs/upstream", "doc");
  const upstreamScripts = collectUpstreamAssets(resolvedRoot, "scripts/upstream", "script");

  const catalog: EcosystemCatalog = {
    rootDir: resolvedRoot,
    sources,
    palettes,
    styles,
    typography,
    uxGuidelines,
    icons,
    phosphorRecipes,
    impeccableRefs,
    hallmarkBriefs,
    webFeatures,
    skills,
    upstreamExamples,
    upstreamDocs,
    upstreamScripts,
  };
  catalogCache.set(resolvedRoot, catalog);
  return catalog;
}

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .split(/[^a-z0-9#+_-]+/)
    .filter((t) => t.length >= 2);
}

function scoreFields(tokens: string[], primaryText: string, secondaryText: string): number {
  if (tokens.length === 0) return 0;
  const p = primaryText.toLowerCase();
  const s = secondaryText.toLowerCase();
  let score = 0;
  for (const tok of tokens) {
    if (p === tok) score += 10;
    else if (p.includes(tok)) score += 5;
    if (s.includes(tok)) score += 2;
  }
  return score;
}

export function searchEcosystem(
  query: string,
  options: { limit?: number; kinds?: EcosystemSearchHit["kind"][]; rootDir?: string } = {},
): EcosystemSearchHit[] {
  const catalog = loadEcosystemCatalog(options.rootDir);
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const allowed = options.kinds ? new Set(options.kinds) : null;
  const hits: EcosystemSearchHit[] = [];

  if (!allowed || allowed.has("palette")) {
    for (const p of catalog.palettes) {
      const score = scoreFields(tokens, p.productType, `${p.notes} ${p.primary} ${p.accent}`);
      if (score > 0) {
        hits.push({
          kind: "palette",
          id: `palette-${p.id}`,
          title: p.productType,
          summary: `${p.primary} / ${p.accent} on ${p.background} — ${p.notes}`,
          score,
          source: "ui-ux-pro-max/colors.csv",
        });
      }
    }
  }

  if (!allowed || allowed.has("style")) {
    for (const st of catalog.styles) {
      const score = scoreFields(tokens, `${st.name} ${st.slug}`, `${st.keywords} ${st.bestFor}`);
      if (score > 0) {
        hits.push({
          kind: "style",
          id: st.slug || `style-${st.id}`,
          title: st.name,
          summary: `${st.category} — ${st.bestFor || st.keywords}`.slice(0, 180),
          score,
          source: "ui-ux-pro-max/styles.csv",
        });
      }
    }
  }

  if (!allowed || allowed.has("typography")) {
    for (const t of catalog.typography) {
      const score = scoreFields(tokens, `${t.name} ${t.headingFont} ${t.bodyFont}`, `${t.keywords} ${t.bestFor}`);
      if (score > 0) {
        hits.push({
          kind: "typography",
          id: `type-${t.id}`,
          title: `${t.name} (${t.headingFont} + ${t.bodyFont})`,
          summary: `${t.bestFor} — ${t.notes}`.slice(0, 180),
          score,
          source: "ui-ux-pro-max/typography.csv",
        });
      }
    }
  }

  if (!allowed || allowed.has("ux-guideline")) {
    for (const u of catalog.uxGuidelines) {
      const score = scoreFields(tokens, `${u.category} ${u.issue}`, `${u.description} ${u.doRule}`);
      if (score > 0) {
        hits.push({
          kind: "ux-guideline",
          id: `ux-${u.id}`,
          title: `[${u.severity}] ${u.category}: ${u.issue}`,
          summary: `Do: ${u.doRule} | Don't: ${u.dontRule}`.slice(0, 180),
          score,
          source: "ui-ux-pro-max/ux-guidelines.csv",
        });
      }
    }
  }

  if (!allowed || allowed.has("icon")) {
    for (const ic of catalog.icons) {
      const score = scoreFields(tokens, `${ic.iconName} ${ic.category}`, `${ic.keywords} ${ic.bestFor}`);
      if (score > 0) {
        hits.push({
          kind: "icon",
          id: `phosphor-${ic.iconName}`,
          title: `${ic.iconName} (${ic.library})`,
          summary: `${ic.importCode} — ${ic.bestFor}`.slice(0, 180),
          score,
          source: "phosphor-icons + ui-ux-pro-max/icons.csv",
        });
      }
    }
  }

  if (!allowed || allowed.has("impeccable")) {
    for (const ref of catalog.impeccableRefs) {
      const score = scoreFields(tokens, `${ref.id} ${ref.title}`, ref.excerpt);
      if (score > 0) {
        hits.push({
          kind: "impeccable",
          id: ref.id,
          title: ref.title,
          summary: ref.excerpt,
          score,
          source: ref.path,
        });
      }
    }
  }

  if (!allowed || allowed.has("hallmark")) {
    for (const b of catalog.hallmarkBriefs) {
      const score = scoreFields(tokens, `${b.id} ${b.name}`, `${b.brief} ${b.notes}`);
      if (score > 0) {
        hits.push({
          kind: "hallmark",
          id: b.id,
          title: b.name,
          summary: b.brief.slice(0, 180),
          score,
          source: "packages/hallmark/eval/briefs.json",
        });
      }
    }
  }

  if (!allowed || allowed.has("web-feature")) {
    for (const f of catalog.webFeatures) {
      const score = scoreFields(tokens, `${f.id} ${f.title}`, f.excerpt);
      if (score > 0) {
        hits.push({
          kind: "web-feature",
          id: f.id,
          title: f.title,
          summary: f.excerpt,
          score,
          source: f.path,
        });
      }
    }
  }

  if (!allowed || allowed.has("skill")) {
    for (const sk of catalog.skills) {
      const score = scoreFields(tokens, `${sk.name} ${sk.category}`, sk.description);
      if (score > 0) {
        hits.push({
          kind: "skill",
          id: sk.name,
          title: `${sk.name} [${sk.category}]`,
          summary: sk.description.slice(0, 180),
          score,
          source: sk.path,
        });
      }
    }
  }

  if (!allowed || allowed.has("upstream-example")) {
    for (const ex of catalog.upstreamExamples) {
      const score = scoreFields(tokens, `${ex.repo} ${ex.name}`, ex.path);
      if (score > 0) {
        hits.push({
          kind: "upstream-example",
          id: `${ex.repo}/${ex.name}`,
          title: `[${ex.repo}] ${ex.name}`,
          summary: ex.path,
          score,
          source: ex.path,
        });
      }
    }
  }

  if (!allowed || allowed.has("upstream-doc")) {
    for (const d of catalog.upstreamDocs) {
      const score = scoreFields(tokens, `${d.repo} ${d.name}`, d.path);
      if (score > 0) {
        hits.push({
          kind: "upstream-doc",
          id: `${d.repo}/${d.name}`,
          title: `[${d.repo}] ${d.name}`,
          summary: d.path,
          score,
          source: d.path,
        });
      }
    }
  }

  if (!allowed || allowed.has("upstream-script")) {
    for (const sc of catalog.upstreamScripts) {
      const score = scoreFields(tokens, `${sc.repo} ${sc.name}`, sc.path);
      if (score > 0) {
        hits.push({
          kind: "upstream-script",
          id: `${sc.repo}/${sc.name}`,
          title: `[${sc.repo}] ${sc.name}`,
          summary: sc.path,
          score,
          source: sc.path,
        });
      }
    }
  }

  hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return hits.slice(0, options.limit ?? 20);
}

export function paletteToCssVariables(palette: DesignPalette): string {
  return [
    `:root {`,
    `  /* ${palette.productType} — ${palette.notes} */`,
    `  --ay-primary: ${palette.primary};`,
    `  --ay-on-primary: ${palette.onPrimary};`,
    `  --ay-secondary: ${palette.secondary};`,
    `  --ay-on-secondary: ${palette.onSecondary};`,
    `  --ay-accent: ${palette.accent};`,
    `  --ay-on-accent: ${palette.onAccent};`,
    `  --ay-background: ${palette.background};`,
    `  --ay-foreground: ${palette.foreground};`,
    `  --ay-card: ${palette.card};`,
    `  --ay-card-foreground: ${palette.cardForeground};`,
    `  --ay-muted: ${palette.muted};`,
    `  --ay-muted-foreground: ${palette.mutedForeground};`,
    `  --ay-border: ${palette.border};`,
    `  --ay-destructive: ${palette.destructive};`,
    `  --ay-on-destructive: ${palette.onDestructive};`,
    `  --ay-ring: ${palette.ring};`,
    `}`,
  ].join("\n");
}

export function recommendDesignTokens(productQuery: string, rootDir?: string): RecommendedDesignSystem {
  const catalog = loadEcosystemCatalog(rootDir);
  const tokens = tokenize(productQuery);

  const pickBest = <T>(items: T[], scoreFn: (item: T) => number): T | null => {
    let best: T | null = null;
    let bestScore = 0;
    for (const item of items) {
      const s = scoreFn(item);
      if (s > bestScore) {
        bestScore = s;
        best = item;
      }
    }
    return best ?? items[0] ?? null;
  };

  const palette = pickBest(catalog.palettes, (p) => scoreFields(tokens, p.productType, p.notes));
  const style = pickBest(catalog.styles, (s) => scoreFields(tokens, `${s.name} ${s.slug}`, `${s.keywords} ${s.bestFor}`));
  const typography = pickBest(catalog.typography, (t) => scoreFields(tokens, `${t.name} ${t.headingFont}`, `${t.keywords} ${t.bestFor}`));

  const icons = catalog.icons
    .map((ic) => ({ ic, s: scoreFields(tokens, `${ic.iconName} ${ic.category}`, `${ic.keywords} ${ic.bestFor}`) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 6)
    .map((x) => x.ic);

  const uxGuidelines = catalog.uxGuidelines
    .map((u) => ({ u, s: scoreFields(tokens, `${u.category} ${u.issue}`, `${u.description} ${u.doRule}`) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 5)
    .map((x) => x.u);

  const impeccableRefs = catalog.impeccableRefs
    .map((r) => ({ r, s: scoreFields(tokens, `${r.id} ${r.title}`, r.excerpt) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 4)
    .map((x) => x.r);

  const webFeatures = catalog.webFeatures
    .map((f) => ({ f, s: scoreFields(tokens, `${f.id} ${f.title}`, f.excerpt) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 4)
    .map((x) => x.f);

  const seoSkills = catalog.skills.filter((sk) => sk.category === "seo").slice(0, 5);

  return {
    query: productQuery,
    palette,
    style,
    typography,
    icons: icons.length > 0 ? icons : catalog.icons.slice(0, 4),
    uxGuidelines: uxGuidelines.length > 0 ? uxGuidelines : catalog.uxGuidelines.slice(0, 3),
    impeccableRefs: impeccableRefs.length > 0 ? impeccableRefs : catalog.impeccableRefs.slice(0, 3),
    webFeatures: webFeatures.length > 0 ? webFeatures : catalog.webFeatures.slice(0, 3),
    seoSkills,
    cssVariablesBlock: palette ? paletteToCssVariables(palette) : "",
  };
}

export function getEcosystemSummary(rootDir?: string): {
  sources: EcosystemManifestSource[];
  counts: Record<string, number>;
  skillCategories: Record<string, number>;
} {
  const c = loadEcosystemCatalog(rootDir);
  const skillCategories: Record<string, number> = {};
  for (const s of c.skills) {
    skillCategories[s.category] = (skillCategories[s.category] ?? 0) + 1;
  }
  return {
    sources: c.sources,
    counts: {
      palettes: c.palettes.length,
      styles: c.styles.length,
      typography: c.typography.length,
      uxGuidelines: c.uxGuidelines.length,
      icons: c.icons.length,
      phosphorRecipes: c.phosphorRecipes.length,
      impeccableRefs: c.impeccableRefs.length,
      hallmarkBriefs: c.hallmarkBriefs.length,
      webFeatures: c.webFeatures.length,
      skills: c.skills.length,
      upstreamExamples: c.upstreamExamples.length,
      upstreamDocs: c.upstreamDocs.length,
      upstreamScripts: c.upstreamScripts.length,
    },
    skillCategories,
  };
}

export interface GeneratedDocsJsonSummary {
  ok: true;
  outputPath: string;
  tabs: number;
  totalPages: number;
}

/**
 * Generates Mintlify/Bun-schema `docs/docs.json` covering every `.md`/`.mdx` page
 * under `docs/upstream` and `docs/design-specs` (migrated from loose script into canonical owner).
 */
export function generateDocsJson(rootDir?: string): GeneratedDocsJsonSummary {
  const root = resolve(rootDir ?? resolve(import.meta.dir, "..", "..", ".."));
  const docsDir = join(root, "docs");

  const collectPages = (dir: string, out: string[] = []): string[] => {
    if (!existsSync(dir)) return out;
    for (const entry of readdirSync(dir).sort()) {
      if (entry.startsWith(".") || entry === "node_modules") continue;
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) collectPages(full, out);
      else if (entry.endsWith(".md") || entry.endsWith(".mdx")) {
        out.push("/" + relative(docsDir, full).replace(/\\/g, "/").replace(/\.(mdx|md)$/, ""));
      }
    }
    return out;
  };

  const groupsForSubdirs = (baseRel: string, icon: string) => {
    const baseDir = join(docsDir, baseRel);
    if (!existsSync(baseDir)) return [];
    const groups: Array<{ group: string; icon: string; pages: string[] }> = [];
    for (const entry of readdirSync(baseDir).sort()) {
      const full = join(baseDir, entry);
      if (!statSync(full).isDirectory()) continue;
      const pages = collectPages(full);
      if (pages.length > 0) groups.push({ group: entry, icon, pages });
    }
    return groups;
  };

  const docsJson = {
    $schema: "https://mintlify.com/docs.json",
    theme: "aspen",
    name: "ay",
    colors: { light: "#6ca8ff", primary: "#6ca8ff", dark: "#6ca8ff" },
    icons: { library: "lucide" },
    appearance: { default: "system" },
    contextual: { options: ["copy", "view", "claude", "mcp", "vscode"] },
    styling: { codeblocks: { theme: { light: "github-light", dark: "dracula" } } },
    navigation: {
      tabs: [
        {
          tab: "Runtime & Core",
          icon: "terminal",
          groups: [{ group: "Overview", icon: "book-open", pages: ["/index"] }],
        },
        {
          tab: "Upstream Engines (wgpu, gpui, boa, blitz, dioxus, bun)",
          icon: "cpu",
          groups: groupsForSubdirs("upstream", "layers"),
        },
        {
          tab: "Design, Web & SEO Specs",
          icon: "palette",
          groups: groupsForSubdirs("design-specs", "sparkles"),
        },
      ],
    },
  };

  const totalPages = docsJson.navigation.tabs.reduce(
    (acc, t) => acc + t.groups.reduce((gAcc, g) => gAcc + g.pages.length, 0),
    0,
  );
  const outputPath = join(docsDir, "docs.json");
  Bun.write(outputPath, JSON.stringify(docsJson, null, 2) + "\n");
  return { ok: true, outputPath, tabs: docsJson.navigation.tabs.length, totalPages };
}
