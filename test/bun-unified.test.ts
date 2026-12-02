import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import {
  generatePublicRegistry,
  queryPublicRegistry,
} from "@aphrody/aui/ecosystem";
import {
  extractBunNamespaceExports,
  getUnifiedBunInfo,
  lookupBunApiSymbol,
  searchBunDocs,
} from "../packages/ay-bun-kit/src/mcp-lsp.ts";

const REPO_ROOT = resolve(import.meta.dir, "..");

function frameLsp(msg: Record<string, unknown>): string {
  const body = JSON.stringify(msg);
  return `Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n${body}`;
}

function parseLspResponses(raw: string): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  let buf = Buffer.from(raw, "utf8");
  while (buf.length > 0) {
    const sep = buf.indexOf("\r\n\r\n");
    if (sep === -1) break;
    const header = buf.subarray(0, sep).toString("ascii");
    const m = header.match(/Content-Length:\s*(\d+)/i);
    if (!m?.[1]) break;
    const len = Number(m[1]);
    const body = buf.subarray(sep + 4, sep + 4 + len).toString("utf8");
    out.push(JSON.parse(body) as Record<string, unknown>);
    buf = buf.subarray(sep + 4 + len);
  }
  return out;
}

describe("Unified Bun skills, docs, refs, plugin, MCP, and LSP", () => {
  test("unifies all 22 Bun skills, 660+ reference files, and Bun namespace exports", () => {
    const info = getUnifiedBunInfo();
    expect(info.ok).toBe(true);
    expect(Number(info.bunSkillsCount)).toBeGreaterThanOrEqual(22);
    expect(Number(info.bunReferenceFiles)).toBeGreaterThanOrEqual(660);
    expect(info.hasCliCompletions).toBe(true);
    expect(info.hasPluginHooks).toBe(true);

    const ns = extractBunNamespaceExports();
    expect(ns).toContain("serve");
    expect(ns).toContain("spawn");
    expect(ns).toContain("sql");
    expect(ns).toContain("redis");

    const hits = searchBunDocs("ffi dlopen", 5);
    expect(hits.length).toBeGreaterThan(0);

    const api = lookupBunApiSymbol("Bun.serve");
    expect(api.inNamespace).toBe(true);
    expect(api.matches.length).toBeGreaterThan(0);
  });

  test("live MCP JSON-RPC 2.0 server responds to initialize, tools/list, and tools/call", async () => {
    const input =
      [
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {},
        }),
        JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/list",
          params: {},
        }),
        JSON.stringify({
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: {
            name: "bun_api_lookup",
            arguments: { symbol: "Bun.serve" },
          },
        }),
        JSON.stringify({
          jsonrpc: "2.0",
          id: 4,
          method: "tools/call",
          params: {
            name: "ay_public_registry",
            arguments: { section: "summary" },
          },
        }),
      ].join("\n") + "\n";

    const proc = Bun.spawn({
      cmd: [process.execPath, "packages/ay-bun-kit/src/mcp-lsp.ts", "mcp"],
      cwd: REPO_ROOT,
      stdin: new Response(input),
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(stderr).toBe("");
    const msgs = stdout
      .trim()
      .split("\n")
      .map(
        (l) =>
          JSON.parse(l) as { id: number; result?: Record<string, unknown> },
      );
    expect(msgs.length).toBe(4);
    expect((msgs[0]?.result?.serverInfo as { name?: string })?.name).toBe(
      "ay-bun-mcp",
    );
    const toolNames = (
      (msgs[1]?.result?.tools as Array<{ name: string }>) ?? []
    ).map((t) => t.name);
    expect(toolNames).toContain("ay_public_registry");
    const callText =
      (msgs[2]?.result?.content as Array<{ text: string }>)?.[0]?.text ?? "";
    expect(callText).toContain('"inNamespace": true');
    const registryText =
      (msgs[3]?.result?.content as Array<{ text: string }>)?.[0]?.text ?? "";
    expect(registryText).toContain(
      '"agentSkillsIndex": "/.well-known/agent-skills/index.json"',
    );
    expect(exitCode).toBe(0);
  });

  test("public unified Aphrody registry is deterministic and covers skills, plugins, packages, and templates", () => {
    const first = generatePublicRegistry(REPO_ROOT);
    const second = generatePublicRegistry(REPO_ROOT);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first.$schema).toBe(
      "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    );
    expect(first.counts.skills).toBeGreaterThanOrEqual(70);
    expect(first.counts.dynamicPlugins).toBeGreaterThanOrEqual(5);
    expect(first.counts.packages).toBeGreaterThanOrEqual(10);
    expect(first.counts.templates).toBeGreaterThanOrEqual(6);
    const gpui = queryPublicRegistry(first, {
      section: "plugins",
      query: "ay_gpui",
    }) as {
      count: number;
      plugins: Array<{ id: string }>;
    };
    expect(gpui.count).toBe(1);
    expect(gpui.plugins[0]?.id).toBe("ay_gpui");
  });

  test("live LSP Content-Length server responds to initialize, hover, completion, and shutdown", async () => {
    const uri = "file:///virtual/demo.ts";
    const payload = [
      frameLsp({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
      frameLsp({
        jsonrpc: "2.0",
        method: "textDocument/didOpen",
        params: {
          textDocument: {
            uri,
            languageId: "typescript",
            version: 1,
            text: "Bun.serve({ port: 0 });",
          },
        },
      }),
      frameLsp({
        jsonrpc: "2.0",
        id: 2,
        method: "textDocument/hover",
        params: { textDocument: { uri }, position: { line: 0, character: 5 } },
      }),
      frameLsp({
        jsonrpc: "2.0",
        id: 3,
        method: "textDocument/completion",
        params: { textDocument: { uri }, position: { line: 0, character: 4 } },
      }),
      frameLsp({ jsonrpc: "2.0", id: 4, method: "shutdown" }),
      frameLsp({ jsonrpc: "2.0", method: "exit" }),
    ].join("");

    const proc = Bun.spawn({
      cmd: [process.execPath, "packages/ay-bun-kit/src/mcp-lsp.ts", "lsp"],
      cwd: REPO_ROOT,
      stdin: new Response(payload),
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(stderr).toBe("");
    const resps = parseLspResponses(stdout);
    expect(resps.length).toBe(4);
    expect(
      (resps[0]?.result as { serverInfo?: { name?: string } })?.serverInfo
        ?.name,
    ).toBe("ay-bun-lsp");
    const hoverVal =
      (resps[1]?.result as { contents?: { value?: string } })?.contents
        ?.value ?? "";
    expect(hoverVal).toContain("Bun.serve");
    const compItems =
      (resps[2]?.result as { items?: Array<{ label: string }> })?.items ?? [];
    expect(compItems.some((i) => i.label === "serve")).toBe(true);
    expect(exitCode).toBe(0);
  });
});
