/**
 * The six AUI design pillars: Impeccable, Phosphor, Hallmark, UI/UX Pro Max,
 * Modern Web Guidance, and Claude SEO.
 *
 * Search, recommendation and audit logic lives in `crates/aui_design`; these
 * helpers call the `aui` binary (`aui pillars ...`) so TypeScript and Rust share
 * one rule set. Raw catalogs (Impeccable registry, UI/UX Pro Max CSV, Google
 * updates) are read straight from the in-tree data files.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export type PillarId =
  | "impeccable"
  | "phosphor"
  | "hallmark"
  | "ui-ux-pro-max"
  | "modern-web-guidance"
  | "claude-seo";

export const PILLAR_IDS: readonly PillarId[] = [
  "impeccable",
  "phosphor",
  "hallmark",
  "ui-ux-pro-max",
  "modern-web-guidance",
  "claude-seo",
];

export interface PillarSummary {
  readonly id: PillarId;
  readonly description: string;
  readonly items: number;
}

export interface PillarFinding {
  readonly pillar: PillarId;
  readonly rule: string;
  readonly severity: "error" | "warning" | "info";
  readonly message: string;
  readonly suggestion: string;
}

export interface PhosphorIcon {
  readonly name: string;
  readonly component: string;
  readonly tags: readonly string[];
  readonly client_import: string;
}

export interface HallmarkBrief {
  readonly id: string;
  readonly name: string;
  readonly brief: string;
  readonly scope: string;
}

export interface DesignRecommendation {
  readonly product_type: string;
  readonly pattern: string;
  readonly style: string;
  readonly style_keywords: string;
  readonly anti_patterns: string;
  readonly primary: string;
  readonly secondary: string;
  readonly accent: string;
  readonly background: string;
  readonly foreground: string;
  readonly heading_font: string;
  readonly body_font: string;
}

export interface ImpeccableAntipattern {
  readonly id: string;
  readonly category: string;
  readonly scopes: readonly string[] | null;
  readonly severity: string | null;
  readonly name: string;
  readonly description: string;
  readonly skill_section: string | null;
  readonly skill_guideline: string | null;
}

export type UiUxDataset =
  | "styles"
  | "colors"
  | "typography"
  | "motion"
  | "ux-guidelines"
  | "ui-reasoning"
  | "icons"
  | "products"
  | "landing"
  | "charts";

const REPO_ROOT = resolve(import.meta.dir, "..", "..", "..");
const UI_UX_DATA = resolve(
  REPO_ROOT,
  "packages/ui-ux-pro-max/src/ui-ux-pro-max/data",
);

export function resolveAuiBinary(explicitPath?: string): string {
  if (explicitPath) return explicitPath;
  if (Bun.env.AUI_BIN) return Bun.env.AUI_BIN;
  const name = process.platform === "win32" ? "aui.exe" : "aui";
  for (const profile of ["release-thin", "release", "debug"]) {
    const candidate = resolve(REPO_ROOT, "target", profile, name);
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    `aui binary not found (${name}); run 'cargo build -p aui_cli'.`,
  );
}

function runAui(
  args: readonly string[],
  stdin?: string,
  bin?: string,
): { stdout: string; exitCode: number } {
  const proc = Bun.spawnSync([resolveAuiBinary(bin), ...args], {
    stdin: stdin === undefined ? "ignore" : new TextEncoder().encode(stdin),
    stdout: "pipe",
    stderr: "pipe",
  });
  return {
    stdout: new TextDecoder().decode(proc.stdout),
    exitCode: proc.exitCode,
  };
}

function auiJson<T>(args: readonly string[], stdin?: string): T {
  const { stdout, exitCode } = runAui(args, stdin);
  if (exitCode !== 0 && stdout.trim() === "")
    throw new Error(`aui ${args.join(" ")} failed with exit code ${exitCode}`);
  return JSON.parse(stdout) as T;
}

export function getAuiPillarsSummary(): readonly PillarSummary[] {
  return auiJson<PillarSummary[]>(["pillars"]);
}

export function searchPhosphorIcons(query: string): readonly PhosphorIcon[] {
  return auiJson<PhosphorIcon[]>(["pillars", "phosphor", query]);
}

export function getHallmarkBriefs(): readonly HallmarkBrief[] {
  return auiJson<HallmarkBrief[]>(["pillars", "hallmark"]);
}

export function recommendDesignSystem(
  query: string,
): DesignRecommendation | null {
  return auiJson<DesignRecommendation | null>(["pillars", "recommend", query]);
}

/** Audit rendered HTML across the Impeccable, Modern Web Guidance and Claude SEO rules. */
export function auditHtmlWithPillars(html: string): readonly PillarFinding[] {
  return auiJson<PillarFinding[]>(["pillars", "audit", "-"], html);
}

export function getImpeccableAntipatterns(filter?: {
  category?: string;
  scope?: string;
}): readonly ImpeccableAntipattern[] {
  const file = resolve(
    REPO_ROOT,
    "packages/aui/data/impeccable-antipatterns.json",
  );
  const all = JSON.parse(readFileSync(file, "utf8")) as ImpeccableAntipattern[];
  return all.filter(
    (r) =>
      (!filter?.category || r.category === filter.category) &&
      (!filter?.scope || (r.scopes ?? []).includes(filter.scope)),
  );
}

export function parseCsv(text: string): Array<Record<string, string>> {
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      records.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") field += c;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    records.push(row);
  }
  const [header, ...rest] = records;
  if (!header) return [];
  return rest
    .filter((r) => r.some((f) => f !== ""))
    .map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

/** Keyword search over a UI/UX Pro Max dataset; rows are ranked by matched query terms. */
export function queryUiUxProMax(
  dataset: UiUxDataset,
  query: string,
  limit = 10,
): Array<Record<string, string>> {
  const rows = parseCsv(
    readFileSync(resolve(UI_UX_DATA, `${dataset}.csv`), "utf8"),
  );
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1);
  if (terms.length === 0) return rows.slice(0, limit);
  return rows
    .map((row) => {
      const hay = Object.values(row).join(" ").toLowerCase();
      return { row, score: terms.filter((t) => hay.includes(t)).length };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.row);
}

export interface GoogleUpdate {
  readonly date: string;
  readonly name: string;
  readonly kind: string;
  readonly source: string;
  readonly notes: string;
}

export function getClaudeSeoUpdates(): readonly GoogleUpdate[] {
  const raw = JSON.parse(
    readFileSync(
      resolve(REPO_ROOT, "packages/claude-seo/data/google-updates.json"),
      "utf8",
    ),
  ) as {
    updates: GoogleUpdate[];
  };
  return raw.updates;
}
