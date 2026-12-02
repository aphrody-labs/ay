#!/usr/bin/env bun
/**
 * Public Unified Aphrody Plugin & Skills Registry (`@aphrody/aui/ecosystem`).
 *
 * Scans live workspace sources deterministically:
 *   - `.agents/skills/<name>/SKILL.md` -> Agent Skills Discovery (`/.well-known/agent-skills/index.json`)
 *   - `src/ay_*` and `crates/ay_*` -> Dynamic `cdylib` and core Rust plugins
 *   - `packages/<name>/package.json` -> Public Bun/TypeScript SDK & ecosystem packages
 *   - Copy-ready showcase templates for Web, Desktop, Mobile, TUI/CLI, MCP, and CodeMode
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

export type SkillCategory = "bun" | "seo" | "design" | "graphics" | "runtime";

export interface AgentSkillEntry {
  readonly name: string;
  readonly type: "skill-md";
  readonly description: string;
  readonly url: string;
  readonly path: string;
  readonly category: SkillCategory;
  readonly digest: string;
  readonly referenceCount: number;
}

export interface AphrodyPluginEntry {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly kind: "cdylib" | "core";
  readonly dynamic: boolean;
  readonly abiVersion: number;
  readonly path: string;
  readonly license: string;
  readonly description: string;
}

export interface WorkspacePackageEntry {
  readonly name: string;
  readonly version: string;
  readonly path: string;
  readonly description: string;
  readonly license: string;
  readonly private: boolean;
  readonly exports: readonly string[];
}

export interface ShowcaseTemplateEntry {
  readonly id: string;
  readonly title: string;
  readonly surface: "web" | "desktop" | "mobile" | "cli" | "mcp" | "codemode";
  readonly description: string;
  readonly language: string;
  readonly command: string;
  readonly snippet: string;
}

export interface PublicRegistryCatalog {
  readonly $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json";
  readonly schemaVersion: "1.0.0";
  readonly version: string;
  readonly generatedBy: "@aphrody/aui/ecosystem";
  readonly repository: "https://github.com/aphrody-labs/ay";
  readonly endpoints: {
    readonly agentSkillsIndex: "/.well-known/agent-skills/index.json";
    readonly publicRegistry: "/api/registry/public";
    readonly health: "/health";
    readonly agent: "/agents/ay-edge-agent/default";
  };
  readonly counts: {
    readonly skills: number;
    readonly plugins: number;
    readonly dynamicPlugins: number;
    readonly packages: number;
    readonly templates: number;
  };
  readonly skills: readonly AgentSkillEntry[];
  readonly plugins: readonly AphrodyPluginEntry[];
  readonly packages: readonly WorkspacePackageEntry[];
  readonly templates: readonly ShowcaseTemplateEntry[];
}

export interface RegistryQueryOptions {
  readonly section?:
    "all" | "skills" | "plugins" | "packages" | "templates" | "summary";
  readonly query?: string;
  readonly category?: string;
  readonly limit?: number;
}

export const SHOWCASE_TEMPLATES: readonly ShowcaseTemplateEntry[] = [
  {
    id: "web-edge-worker",
    title: "Web / Edge WASM32 + WebGPU Worker",
    surface: "web",
    description:
      "Cross-origin isolated Cloudflare Worker serving WASM32, SharedArrayBuffer, R2 releases, and AyEdgeAgent.",
    language: "ts",
    command: "cd .cloudflare/edge && bunx wrangler dev",
    snippet: `const health = await fetch("https://ay-edge.aphrody-labs.workers.dev/health").then((r) => r.json());
const registry = await fetch("https://ay-edge.aphrody-labs.workers.dev/.well-known/agent-skills/index.json").then((r) => r.json());
console.log({ isolated: health.isolation, skills: registry.counts.skills, plugins: registry.counts.plugins });`,
  },
  {
    id: "desktop-gpui-wgpu",
    title: "Desktop GPUI + wgpu 30.0.2 + Naga Plugin",
    surface: "desktop",
    description:
      "Invoke the in-tree GPUI / wgpu / Naga / winit dynamic cdylib plugin directly from stock Bun canary via bun:ffi.",
    language: "ts",
    command: "bun run showcase",
    snippet: `import { openAyPlugin } from "@aphrody/ay-plugin-sdk";

const gpui = openAyPlugin("gpui");
try {
  console.log(gpui.invokeJson("wgpu-info"));
  console.log(gpui.invokeJson("naga-compile"));
} finally {
  gpui.close();
}`,
  },
  {
    id: "mobile-aui-ssr",
    title: "Mobile & Responsive AUI React 19 SSR",
    surface: "mobile",
    description:
      "Compile responsive Base UI + Tailwind v4 + AG-UI surfaces with native Naga shader validation and anti-slop gate.",
    language: "ts",
    command: "bun test ./test/aui.test.ts",
    snippet: `import { compileAgUiPage, renderDefaultAuiShowcaseSsr } from "@aphrody/aui";

const ssrHtml = renderDefaultAuiShowcaseSsr();
const { compiled } = compileAgUiPage({
  title: "AUI Mobile Surface",
  description: "Responsive W3C + WebGPU surface",
  preset: "astryx-dark",
  lang: "en",
  origin_url: "https://ay-edge.aphrody-labs.workers.dev",
  root: { id: "root", kind: "surface", label: "Main", variant: "default", children: [] },
});`,
  },
  {
    id: "cli-lean-core",
    title: "TUI / CLI Zero-JSC Lean Core + Ecosystem",
    surface: "cli",
    description:
      "Build the < 6 MiB zero-JSC pure-Rust ay binary and inspect the live Aphrody plugin and skills registry.",
    language: "bash",
    command: "bun run ecosystem registry",
    snippet: `bun run check
bun run build:core
bun run build:plugins
bun run ecosystem summary`,
  },
  {
    id: "mcp-public-registry",
    title: "MCP JSON-RPC 2.0 Public Registry Tool",
    surface: "mcp",
    description:
      "Query all public Aphrody skills, dynamic cdylib plugins, packages, and templates over stdio MCP.",
    language: "bash",
    command: "bun run mcp:bun",
    snippet: `printf '%s\\n' \\
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}' \\
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"ay_public_registry","arguments":{"section":"summary"}}}' \\
  | bun packages/ay-bun-kit/src/mcp-lsp.ts mcp`,
  },
  {
    id: "codemode-agent-ws",
    title: "CodeMode Live AyEdgeAgent Telemetry",
    surface: "codemode",
    description:
      "Ping or connect via WebSocket to the stateful AyEdgeAgent Durable Object on Cloudflare Workers.",
    language: "ts",
    command:
      "curl -s https://ay-edge.aphrody-labs.workers.dev/agents/ay-edge-agent/default/status",
    snippet: `const status = await fetch("https://ay-edge.aphrody-labs.workers.dev/agents/ay-edge-agent/default/status").then((r) => r.json());
const ws = new WebSocket("wss://ay-edge.aphrody-labs.workers.dev/agents/ay-edge-agent/default");
ws.addEventListener("message", (event) => console.log("agent:", event.data));`,
  },
];

export function resolveAyRepoRoot(): string {
  return resolve(dirname(Bun.fileURLToPath(import.meta.url)), "../../..");
}

function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function unquoteYaml(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').trim();
  }
  return trimmed;
}

function parseSkillFrontmatter(markdown: string): {
  name?: string;
  description?: string;
} {
  const normalized = markdown.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) return {};
  const endIdx = normalized.indexOf("\n---", 4);
  if (endIdx === -1) return {};
  const block = normalized.slice(4, endIdx);
  const lines = block.split("\n");
  let name: string | undefined;
  let description: string | undefined;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    const key = m[1];
    let val = m[2] ?? "";
    if (val === ">" || val === "|" || val === ">-" || val === "|-") {
      const folded: string[] = [];
      while (i + 1 < lines.length && /^[ \t]+/.test(lines[i + 1] ?? "")) {
        i += 1;
        folded.push((lines[i] ?? "").trim());
      }
      val = folded.join(" ");
    }
    if (key === "name") name = unquoteYaml(val);
    if (key === "description") description = unquoteYaml(val);
  }
  return { name, description };
}

function classifySkill(name: string): SkillCategory {
  if (name.startsWith("bun-")) return "bun";
  if (
    name.startsWith("seo") ||
    name === "web-baseline" ||
    name === "modern-web-guidance"
  )
    return "seo";
  if (
    name.includes("wgpu") ||
    name.includes("gpui") ||
    name.includes("nsh") ||
    name === "aaa-engine" ||
    name === "open-studio-native" ||
    name === "upstream-showcases"
  ) {
    return "graphics";
  }
  if (
    name.includes("design") ||
    name.includes("brand") ||
    name.includes("ui") ||
    name === "hallmark" ||
    name === "impeccable" ||
    name === "slides"
  ) {
    return "design";
  }
  return "runtime";
}

function countFilesRecursive(dir: string): number {
  if (!existsSync(dir)) return 0;
  let total = 0;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, ent.name);
    if (ent.isDirectory()) total += countFilesRecursive(full);
    else if (ent.isFile()) total += 1;
  }
  return total;
}

function readWorkspaceMeta(root: string): { version: string; license: string } {
  const pkgPath = join(root, "package.json");
  let version = "2026.12.0";
  if (existsSync(pkgPath)) {
    const parsed = JSON.parse(readFileSync(pkgPath, "utf8")) as {
      version?: string;
    };
    if (typeof parsed.version === "string" && parsed.version.length > 0) {
      version = parsed.version;
    }
  }
  let license = "MIT OR Apache-2.0";
  const cargoPath = join(root, "Cargo.toml");
  if (existsSync(cargoPath)) {
    const raw = readFileSync(cargoPath, "utf8");
    const m = raw.match(/^\s*license\s*=\s*"([^"]+)"/m);
    if (m?.[1]) license = m[1];
  }
  return { version, license };
}

function parseCargoField(toml: string, field: string): string | null {
  const m = toml.match(new RegExp(`^\\s*${field}\\s*=\\s*"([^"]+)"`, "m"));
  return m?.[1] ?? null;
}

function scanSkills(root: string): AgentSkillEntry[] {
  const skillsDir = join(root, ".agents/skills");
  if (!existsSync(skillsDir)) return [];
  const dirs = readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b));

  const out: AgentSkillEntry[] = [];
  for (const dir of dirs) {
    const skillPath = join(skillsDir, dir, "SKILL.md");
    if (!existsSync(skillPath)) continue;
    const raw = readFileSync(skillPath, "utf8");
    const fm = parseSkillFrontmatter(raw);
    const name = fm.name && fm.name.length > 0 ? fm.name : dir;
    const description =
      fm.description && fm.description.length > 0
        ? fm.description
        : `Aphrody agent skill (${dir}).`;
    const refsDir = join(skillsDir, dir, "references");
    out.push({
      name,
      type: "skill-md",
      description,
      url: `/.well-known/agent-skills/${dir}/SKILL.md`,
      path: `.agents/skills/${dir}/SKILL.md`,
      category: classifySkill(dir),
      digest: `sha256:${sha256Hex(raw)}`,
      referenceCount: countFilesRecursive(refsDir),
    });
  }
  return out;
}

function scanPlugins(
  root: string,
  workspaceVersion: string,
  workspaceLicense: string,
): AphrodyPluginEntry[] {
  const roots: Array<{ dir: string; prefix: string }> = [
    { dir: join(root, "src"), prefix: "src" },
    { dir: join(root, "crates"), prefix: "crates" },
  ];
  const out: AphrodyPluginEntry[] = [];

  for (const { dir, prefix } of roots) {
    if (!existsSync(dir)) continue;
    const entries = readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.startsWith("ay_"))
      .map((d) => d.name)
      .sort((a, b) => a.localeCompare(b));

    for (const entry of entries) {
      const cargoPath = join(dir, entry, "Cargo.toml");
      if (!existsSync(cargoPath)) continue;
      const toml = readFileSync(cargoPath, "utf8");
      const name = parseCargoField(toml, "name") ?? entry;
      const version = parseCargoField(toml, "version") ?? workspaceVersion;
      const license = parseCargoField(toml, "license") ?? workspaceLicense;
      const description =
        parseCargoField(toml, "description") ??
        `Aphrody ay Rust plugin (${name}).`;
      const isCdylib = /crate-type\s*=\s*\[[^\]]*"cdylib"/.test(toml);
      out.push({
        id: name,
        name,
        version,
        kind: isCdylib ? "cdylib" : "core",
        dynamic: isCdylib,
        abiVersion: 1,
        path: `${prefix}/${entry}`,
        license,
        description,
      });
    }
  }

  out.sort(
    (a, b) => Number(b.dynamic) - Number(a.dynamic) || a.id.localeCompare(b.id),
  );
  return out;
}

function scanPackages(root: string): WorkspacePackageEntry[] {
  const packagesDir = join(root, "packages");
  if (!existsSync(packagesDir)) return [];
  const dirs = readdirSync(packagesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b));

  const out: WorkspacePackageEntry[] = [];
  for (const dir of dirs) {
    const pkgPath = join(packagesDir, dir, "package.json");
    if (!existsSync(pkgPath)) continue;
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
        name?: string;
        version?: string;
        description?: string;
        license?: string;
        private?: boolean;
        exports?: Record<string, unknown> | string;
      };
      const exportKeys =
        typeof pkg.exports === "string"
          ? ["."]
          : pkg.exports && typeof pkg.exports === "object"
            ? Object.keys(pkg.exports).sort((a, b) => a.localeCompare(b))
            : [];
      out.push({
        name: pkg.name ?? dir,
        version: pkg.version ?? "0.0.0",
        path: `packages/${dir}`,
        description: pkg.description ?? `Workspace package (${dir}).`,
        license: pkg.license ?? "MIT OR Apache-2.0",
        private: Boolean(pkg.private),
        exports: exportKeys,
      });
    } catch {
      // skip malformed package.json if any
    }
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

export function generatePublicRegistry(
  repoRoot = resolveAyRepoRoot(),
): PublicRegistryCatalog {
  const meta = readWorkspaceMeta(repoRoot);
  const skills = scanSkills(repoRoot);
  const plugins = scanPlugins(repoRoot, meta.version, meta.license);
  const packages = scanPackages(repoRoot);
  const dynamicPlugins = plugins.filter((p) => p.dynamic).length;

  return {
    $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    schemaVersion: "1.0.0",
    version: meta.version,
    generatedBy: "@aphrody/aui/ecosystem",
    repository: "https://github.com/aphrody-labs/ay",
    endpoints: {
      agentSkillsIndex: "/.well-known/agent-skills/index.json",
      publicRegistry: "/api/registry/public",
      health: "/health",
      agent: "/agents/ay-edge-agent/default",
    },
    counts: {
      skills: skills.length,
      plugins: plugins.length,
      dynamicPlugins,
      packages: packages.length,
      templates: SHOWCASE_TEMPLATES.length,
    },
    skills,
    plugins,
    packages,
    templates: SHOWCASE_TEMPLATES,
  };
}

export function queryPublicRegistry(
  catalog: PublicRegistryCatalog,
  options: RegistryQueryOptions = {},
): Record<string, unknown> {
  const section = options.section ?? "all";
  const q = (options.query ?? "").trim().toLowerCase();
  const category = (options.category ?? "").trim().toLowerCase();
  const limit =
    typeof options.limit === "number" &&
    Number.isFinite(options.limit) &&
    options.limit > 0
      ? Math.floor(options.limit)
      : undefined;

  const matchesQuery = (...fields: string[]): boolean => {
    if (!q) return true;
    const hay = fields.join(" ").toLowerCase();
    return hay.includes(q);
  };

  const filteredSkills = catalog.skills.filter(
    (s) =>
      (!category || s.category.toLowerCase() === category) &&
      matchesQuery(s.name, s.description, s.category, s.path),
  );
  const filteredPlugins = catalog.plugins.filter((p) =>
    matchesQuery(p.id, p.name, p.description, p.kind, p.path),
  );
  const filteredPackages = catalog.packages.filter((p) =>
    matchesQuery(p.name, p.description, p.path, p.exports.join(" ")),
  );
  const filteredTemplates = catalog.templates.filter((t) =>
    matchesQuery(t.id, t.title, t.surface, t.description, t.command),
  );

  const slice = <T>(items: readonly T[]): readonly T[] =>
    limit === undefined ? items : items.slice(0, limit);

  if (section === "summary") {
    const categories: Record<string, number> = {};
    for (const s of catalog.skills) {
      categories[s.category] = (categories[s.category] ?? 0) + 1;
    }
    return {
      $schema: catalog.$schema,
      version: catalog.version,
      generatedBy: catalog.generatedBy,
      repository: catalog.repository,
      endpoints: catalog.endpoints,
      counts: catalog.counts,
      skillCategories: categories,
      dynamicPlugins: catalog.plugins.filter((p) => p.dynamic).map((p) => p.id),
      surfaces: [...new Set(catalog.templates.map((t) => t.surface))],
    };
  }

  if (section === "skills") {
    return { count: filteredSkills.length, skills: slice(filteredSkills) };
  }
  if (section === "plugins") {
    return { count: filteredPlugins.length, plugins: slice(filteredPlugins) };
  }
  if (section === "packages") {
    return {
      count: filteredPackages.length,
      packages: slice(filteredPackages),
    };
  }
  if (section === "templates") {
    return {
      count: filteredTemplates.length,
      templates: slice(filteredTemplates),
    };
  }

  return {
    ...catalog,
    counts: {
      skills: filteredSkills.length,
      plugins: filteredPlugins.length,
      dynamicPlugins: filteredPlugins.filter((p) => p.dynamic).length,
      packages: filteredPackages.length,
      templates: filteredTemplates.length,
    },
    skills: slice(filteredSkills),
    plugins: slice(filteredPlugins),
    packages: slice(filteredPackages),
    templates: slice(filteredTemplates),
  };
}

export function getEcosystemSummary(
  repoRoot = resolveAyRepoRoot(),
): Record<string, unknown> {
  return queryPublicRegistry(generatePublicRegistry(repoRoot), {
    section: "summary",
  });
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const subcommand = args[0] ?? "summary";
  const repoRoot = resolveAyRepoRoot();

  if (subcommand === "summary") {
    console.log(JSON.stringify(getEcosystemSummary(repoRoot), null, 2));
  } else if (subcommand === "registry") {
    const catalog = generatePublicRegistry(repoRoot);
    const json = `${JSON.stringify(catalog, null, 2)}\n`;
    const writeIdx = args.indexOf("--write");
    if (writeIdx !== -1) {
      const target = args[writeIdx + 1];
      if (!target) {
        console.error("Missing path after --write");
        process.exit(2);
      }
      const absTarget = resolve(repoRoot, target);
      mkdirSync(dirname(absTarget), { recursive: true });
      writeFileSync(absTarget, json, "utf8");
      console.log(
        JSON.stringify({
          ok: true,
          written: target,
          bytes: Buffer.byteLength(json, "utf8"),
          counts: catalog.counts,
        }),
      );
    } else {
      process.stdout.write(json);
    }
  } else {
    console.error(
      "Usage: bun run ecosystem <summary|registry [--write <path>]>",
    );
    process.exit(2);
  }
}
