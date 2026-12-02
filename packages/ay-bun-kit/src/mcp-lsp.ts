#!/usr/bin/env bun
/**
 * Unified Bun MCP (JSON-RPC 2.0 stdio) + LSP (Content-Length JSON-RPC 2.0 stdio) Server for `ay`.
 *
 * Exposes all unified Bun canary skills (22 skills, 664 reference files), `bun-types`, `bun-cli.json`,
 * `brain.md`, and the fused 6-repo Design/Web/SEO/Icons + 253 Upstream Showcases catalog via:
 *   - `bun packages/ay-bun-kit/src/mcp-lsp.ts mcp`   (Model Context Protocol server)
 *   - `bun packages/ay-bun-kit/src/mcp-lsp.ts lsp`   (Language Server Protocol server for Bun APIs + `bun check`)
 *   - `bun packages/ay-bun-kit/src/mcp-lsp.ts info`  (JSON summary of unified Bun surface)
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  generatePublicRegistry,
  queryPublicRegistry,
  type RegistryQueryOptions,
} from "../../aui/src/ecosystem.ts";
export { queryLspFileSymbols, type LspServerKind } from "./lsp-client.ts";

const ROOT = resolve(dirname(Bun.fileURLToPath(import.meta.url)), "../../..");
const SKILLS_DIR = join(ROOT, ".agents/skills");
const BUN_API_REFS_DIR = join(SKILLS_DIR, "bun-api/references");
const BRAIN_MD = join(ROOT, "packages/ay-bun-kit/brain.md");
const BUN_CLI_JSON = existsSync(join(ROOT, "completions/bun-cli.json"))
  ? join(ROOT, "completions/bun-cli.json")
  : join(ROOT, "docs/upstream/bun/completions/bun-cli.json");

export interface BunRefHit {
  skill: string;
  file: string;
  score: number;
  snippet: string;
}

export function listBunSkills(): string[] {
  if (!existsSync(SKILLS_DIR)) return [];
  return readdirSync(SKILLS_DIR)
    .filter(
      (d) =>
        d.startsWith("bun-") && existsSync(join(SKILLS_DIR, d, "SKILL.md")),
    )
    .sort();
}

export function extractBunNamespaceExports(): string[] {
  if (!existsSync(BRAIN_MD)) return [];
  const text = readFileSync(BRAIN_MD, "utf8");
  const match = text.match(/`Bun` namespace exports:\s*([^\n]+)\./);
  if (!match?.[1]) return [];
  return match[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function searchBunDocs(query: string, limit = 10): BunRefHit[] {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9_.-]+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];

  const hits: BunRefHit[] = [];
  for (const skill of listBunSkills()) {
    const skillDir = join(SKILLS_DIR, skill);
    const files: string[] = [join(skillDir, "SKILL.md")];
    const refsDir = join(skillDir, "references");
    if (existsSync(refsDir)) {
      const walk = (dir: string): void => {
        for (const ent of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, ent.name);
          if (ent.isDirectory()) {
            walk(full);
          } else if (
            ent.isFile() &&
            (ent.name.endsWith(".md") ||
              ent.name.endsWith(".mdx") ||
              ent.name.endsWith(".d.ts"))
          ) {
            files.push(full);
          }
        }
      };
      walk(refsDir);
    }

    for (const file of files) {
      const rel = file.slice(ROOT.length + 1).replaceAll("\\", "/");
      const lowPath = rel.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (lowPath.includes(tok)) score += 6;
      }
      let content = "";
      if (score > 0 || files.length <= 40) {
        content = readFileSync(file, "utf8");
        const lowBody = content.toLowerCase();
        for (const tok of tokens) {
          if (lowBody.includes(tok)) score += 2;
        }
      }
      if (score > 0) {
        if (!content) content = readFileSync(file, "utf8");
        const firstIdx = Math.max(
          0,
          content.toLowerCase().indexOf(tokens[0] ?? ""),
        );
        const snippet = content
          .slice(Math.max(0, firstIdx - 60), firstIdx + 180)
          .replace(/\s+/g, " ")
          .trim();
        hits.push({ skill, file: rel, score, snippet });
      }
    }
  }

  hits.sort((a, b) => b.score - a.score || a.file.localeCompare(b.file));
  return hits.slice(0, limit);
}

export function lookupBunApiSymbol(symbol: string): {
  symbol: string;
  inNamespace: boolean;
  matches: Array<{ file: string; excerpt: string }>;
} {
  const clean = symbol.replace(/^Bun\./, "").trim();
  const ns = extractBunNamespaceExports();
  const inNamespace = ns.includes(clean);
  const matches: Array<{ file: string; excerpt: string }> = [];

  if (existsSync(BUN_API_REFS_DIR)) {
    for (const ent of readdirSync(BUN_API_REFS_DIR, { withFileTypes: true })) {
      if (!ent.isFile() || !ent.name.endsWith(".md")) continue;
      const full = join(BUN_API_REFS_DIR, ent.name);
      const text = readFileSync(full, "utf8");
      const needle = clean.toLowerCase();
      const idx = text.toLowerCase().indexOf(needle);
      if (idx !== -1) {
        const start = Math.max(
          0,
          text.lastIndexOf("\n", Math.max(0, idx - 120)),
        );
        const end = Math.min(text.length, idx + 320);
        matches.push({
          file: `.agents/skills/bun-api/references/${ent.name}`,
          excerpt: text.slice(start, end).trim(),
        });
        if (matches.length >= 5) break;
      }
    }
  }

  return { symbol: clean, inNamespace, matches };
}

export function getUnifiedBunInfo(): Record<string, unknown> {
  const skills = listBunSkills();
  let refFiles = 0;
  for (const sk of skills) {
    const rd = join(SKILLS_DIR, sk, "references");
    if (!existsSync(rd)) continue;
    const countDir = (dir: string): void => {
      for (const ent of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, ent.name);
        if (ent.isDirectory()) countDir(p);
        else if (ent.isFile()) refFiles += 1;
      }
    };
    countDir(rd);
  }
  return {
    ok: true,
    runtime: `bun ${Bun.version}`,
    bunSkillsCount: skills.length,
    bunSkills: skills,
    bunReferenceFiles: refFiles,
    bunNamespaceExportsCount: extractBunNamespaceExports().length,
    hasCliCompletions: existsSync(BUN_CLI_JSON),
    hasPluginHooks: existsSync(
      join(ROOT, "packages/ay-bun-kit/hooks/hooks.json"),
    ),
  };
}

// ---------------------------------------------------------------------------
// MCP Server (JSON-RPC 2.0 over newline-delimited stdio)
// ---------------------------------------------------------------------------
const MCP_TOOLS = [
  {
    name: "bun_docs_search",
    description:
      "Search all 22 unified Bun canary skills, 664 reference files, API docs, guides, and changelogs.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        limit: { type: "number" },
      },
      required: ["query"],
    },
  },
  {
    name: "bun_api_lookup",
    description:
      "Look up exact Bun namespace API signature and documentation from unified bun-types/bun-api references.",
    inputSchema: {
      type: "object",
      properties: {
        symbol: {
          type: "string",
          description:
            "Symbol name such as 'serve', 'Bun.ffi', 'sql', 's3', 'spawn'",
        },
      },
      required: ["symbol"],
    },
  },
  {
    name: "bun_check_file",
    description:
      "Run live Bun TypeScript 7 (`bun check`) diagnostics on the workspace or a target tsconfig.",
    inputSchema: {
      type: "object",
      properties: {
        tsconfig: { type: "string" },
      },
    },
  },
  {
    name: "ay_public_registry",
    description:
      "Query the unified public Aphrody plugin, agent skills (/.well-known/agent-skills/index.json), workspace packages, and showcase templates registry.",
    inputSchema: {
      type: "object",
      properties: {
        section: {
          type: "string",
          enum: [
            "all",
            "skills",
            "plugins",
            "packages",
            "templates",
            "summary",
          ],
          description: "Registry section to return (defaults to 'all').",
        },
        query: {
          type: "string",
          description:
            "Optional case-insensitive filter across names, descriptions, and paths.",
        },
        category: {
          type: "string",
          description:
            "Optional skill category filter (bun, seo, design, graphics, runtime).",
        },
        limit: {
          type: "number",
          description: "Optional maximum number of items per section.",
        },
      },
    },
  },
];

interface JsonRpcReq {
  jsonrpc?: string;
  id?: number | string | null;
  method?: string;
  params?: Record<string, unknown>;
}

function handleMcpRequest(req: JsonRpcReq): Record<string, unknown> | null {
  const id = req.id;
  const method = req.method ?? "";

  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "ay-bun-mcp", version: "1.4.6" },
      },
    };
  }
  if (method === "notifications/initialized") {
    return null;
  }
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } };
  }
  if (method === "tools/call") {
    const params = req.params ?? {};
    const name = String(params.name ?? "");
    const args = (params.arguments ?? {}) as Record<string, unknown>;
    let data: unknown;
    if (name === "bun_docs_search") {
      data = searchBunDocs(String(args.query ?? ""), Number(args.limit ?? 8));
    } else if (name === "bun_api_lookup") {
      data = lookupBunApiSymbol(String(args.symbol ?? ""));
    } else if (name === "bun_check_file") {
      const cfg = String(args.tsconfig ?? "./tsconfig.json");
      const r = Bun.spawnSync(
        [process.execPath, "check", "--no-script", "-p", cfg],
        {
          cwd: ROOT,
          stdout: "pipe",
          stderr: "pipe",
        },
      );
      data = {
        ok: r.exitCode === 0,
        exitCode: r.exitCode,
        stdout: new TextDecoder().decode(r.stdout),
        stderr: new TextDecoder().decode(r.stderr),
      };
    } else if (name === "ay_public_registry") {
      const catalog = generatePublicRegistry(ROOT);
      const opts: RegistryQueryOptions = {
        section:
          typeof args.section === "string"
            ? (args.section as RegistryQueryOptions["section"])
            : "all",
        query: typeof args.query === "string" ? args.query : undefined,
        category: typeof args.category === "string" ? args.category : undefined,
        limit: typeof args.limit === "number" ? args.limit : undefined,
      };
      data = queryPublicRegistry(catalog, opts);
    } else {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Unknown MCP tool: ${name}` },
      };
    }
    return {
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      },
    };
  }
  if (id === undefined) return null;
  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}

async function runMcpServer(): Promise<void> {
  const decoder = new TextDecoder();
  let buf = "";
  for await (const chunk of Bun.stdin.stream()) {
    buf += decoder.decode(chunk, { stream: true });
    let nl = buf.indexOf("\n");
    while (nl !== -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line.length > 0) {
        try {
          const req = JSON.parse(line) as JsonRpcReq;
          const resp = handleMcpRequest(req);
          if (resp) {
            process.stdout.write(`${JSON.stringify(resp)}\n`);
          }
        } catch (err) {
          process.stdout.write(
            `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: String(err) } })}\n`,
          );
        }
      }
      nl = buf.indexOf("\n");
    }
  }
}

// ---------------------------------------------------------------------------
// LSP Server (JSON-RPC 2.0 with `Content-Length: N\r\n\r\n` framing)
// ---------------------------------------------------------------------------
function writeLspMessage(msg: Record<string, unknown>): void {
  const body = JSON.stringify(msg);
  const bytes = Buffer.byteLength(body, "utf8");
  process.stdout.write(`Content-Length: ${bytes}\r\n\r\n${body}`);
}

function wordAtPosition(text: string, line: number, character: number): string {
  const lines = text.split(/\r?\n/);
  const target = lines[line] ?? "";
  let start = Math.min(character, target.length);
  let end = start;
  while (start > 0 && /[A-Za-z0-9_.$]/.test(target[start - 1] ?? ""))
    start -= 1;
  while (end < target.length && /[A-Za-z0-9_.$]/.test(target[end] ?? ""))
    end += 1;
  return target.slice(start, end);
}

async function runLspServer(): Promise<void> {
  const docs = new Map<string, string>();
  const bunExports = extractBunNamespaceExports();
  let rawBuf = Buffer.alloc(0);

  const handleMessage = (msg: JsonRpcReq): boolean => {
    const method = msg.method ?? "";
    const id = msg.id;

    if (method === "initialize") {
      writeLspMessage({
        jsonrpc: "2.0",
        id,
        result: {
          capabilities: {
            textDocumentSync: 1,
            hoverProvider: true,
            completionProvider: { triggerCharacters: ["."] },
          },
          serverInfo: { name: "ay-bun-lsp", version: `1.4.6 (${Bun.version})` },
        },
      });
      return false;
    }
    if (method === "textDocument/didOpen") {
      const td = (msg.params?.textDocument ?? {}) as {
        uri?: string;
        text?: string;
      };
      if (td.uri && typeof td.text === "string") {
        docs.set(td.uri, td.text);
      }
      return false;
    }
    if (method === "textDocument/didChange") {
      const td = (msg.params?.textDocument ?? {}) as { uri?: string };
      const changes = (msg.params?.contentChanges ?? []) as Array<{
        text?: string;
      }>;
      const last = changes[changes.length - 1];
      if (td.uri && typeof last?.text === "string") {
        docs.set(td.uri, last.text);
      }
      return false;
    }
    if (method === "textDocument/hover") {
      const td = (msg.params?.textDocument ?? {}) as { uri?: string };
      const pos = (msg.params?.position ?? {}) as {
        line?: number;
        character?: number;
      };
      const text = td.uri
        ? (docs.get(td.uri) ??
          (td.uri.startsWith("file://") && existsSync(fileURLToPath(td.uri))
            ? readFileSync(fileURLToPath(td.uri), "utf8")
            : ""))
        : "";
      const word = wordAtPosition(text, pos.line ?? 0, pos.character ?? 0);
      const lookup = lookupBunApiSymbol(word);
      const md =
        lookup.matches.length > 0
          ? `**Bun API \`${word}\`** (${lookup.inNamespace ? "in `Bun` namespace" : "reference"})\n\n${lookup.matches[0]!.excerpt}`
          : lookup.inNamespace
            ? `**\`Bun.${lookup.symbol}\`** — built-in Bun ${Bun.version} API`
            : null;
      writeLspMessage({
        jsonrpc: "2.0",
        id,
        result: md ? { contents: { kind: "markdown", value: md } } : null,
      });
      return false;
    }
    if (method === "textDocument/completion") {
      const items = bunExports.map((name) => ({
        label: name,
        kind: 3,
        detail: `Bun.${name} (Bun ${Bun.version})`,
      }));
      writeLspMessage({
        jsonrpc: "2.0",
        id,
        result: { isIncomplete: false, items },
      });
      return false;
    }
    if (method === "shutdown") {
      writeLspMessage({ jsonrpc: "2.0", id, result: null });
      return false;
    }
    if (method === "exit") {
      return true;
    }
    if (id !== undefined) {
      writeLspMessage({ jsonrpc: "2.0", id, result: null });
    }
    return false;
  };

  for await (const chunk of Bun.stdin.stream()) {
    rawBuf = Buffer.concat([rawBuf, Buffer.from(chunk)]);
    while (true) {
      const sep = rawBuf.indexOf("\r\n\r\n");
      if (sep === -1) break;
      const header = rawBuf.subarray(0, sep).toString("ascii");
      const m = header.match(/Content-Length:\s*(\d+)/i);
      if (!m?.[1]) {
        rawBuf = rawBuf.subarray(sep + 4);
        continue;
      }
      const len = Number(m[1]);
      if (rawBuf.length < sep + 4 + len) break;
      const body = rawBuf.subarray(sep + 4, sep + 4 + len).toString("utf8");
      rawBuf = rawBuf.subarray(sep + 4 + len);
      const msg = JSON.parse(body) as JsonRpcReq;
      if (handleMessage(msg)) return;
    }
  }
}

if (import.meta.main) {
  const mode = process.argv[2] ?? "info";
  if (mode === "mcp") {
    await runMcpServer();
  } else if (mode === "lsp") {
    await runLspServer();
  } else if (mode === "info") {
    console.log(JSON.stringify(getUnifiedBunInfo(), null, 2));
  } else if (mode === "search") {
    const q = process.argv.slice(3).join(" ");
    console.log(JSON.stringify(searchBunDocs(q, 10), null, 2));
  } else {
    console.error(
      `Usage: bun ${basename(import.meta.filename)} <mcp|lsp|info|search ...>`,
    );
    process.exit(2);
  }
}
