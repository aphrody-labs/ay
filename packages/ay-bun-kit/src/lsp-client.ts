/**
 * Live LSP JSON-RPC 2.0 client over `Bun.spawn` stdin/stdout (`Content-Length: N\r\n\r\n`).
 * Supports `clangd`, `rust-analyzer`, and `ty server`.
 */

import { existsSync, readFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type LspServerKind = "clangd" | "rust-analyzer" | "ty" | "ty server";

export interface LspPosition {
  line: number;
  character: number;
}

export interface LspRange {
  start: LspPosition;
  end: LspPosition;
}

export interface LspLocation {
  uri: string;
  range: LspRange;
}

export interface LspDiagnostic {
  range: LspRange;
  severity?: number;
  code?: string | number;
  source?: string;
  message: string;
}

export interface LspSymbol {
  name: string;
  kind: number;
  kindName: string;
  detail?: string;
  line: number;
  character: number;
  endLine: number;
  endCharacter: number;
  uri?: string;
  containerName?: string;
}

export interface LspHoverResult {
  contents: string;
  range?: LspRange;
}

export interface LspInitializeResult {
  capabilities: Record<string, unknown>;
  serverInfo?: { name: string; version?: string };
}

export interface LspClientOptions {
  server: LspServerKind;
  cwd?: string;
  args?: string[];
  requestTimeoutMs?: number;
}

interface JsonRpcMessage {
  jsonrpc: "2.0";
  id?: number | string;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  method: string;
}

const SYMBOL_KIND_NAMES: Record<number, string> = {
  1: "File",
  2: "Module",
  3: "Namespace",
  4: "Package",
  5: "Class",
  6: "Method",
  7: "Property",
  8: "Field",
  9: "Constructor",
  10: "Enum",
  11: "Interface",
  12: "Function",
  13: "Variable",
  14: "Constant",
  15: "String",
  16: "Number",
  17: "Boolean",
  18: "Array",
  19: "Object",
  20: "Key",
  21: "Null",
  22: "EnumMember",
  23: "Struct",
  24: "Event",
  25: "Operator",
  26: "TypeParameter",
};

export function filePathToUri(filePath: string): string {
  return pathToFileURL(resolve(filePath)).href;
}

export function inferLanguageId(filePath: string): string {
  switch (extname(filePath).toLowerCase()) {
    case ".c":
      return "c";
    case ".h":
      return "c";
    case ".cc":
    case ".cpp":
    case ".cxx":
    case ".hpp":
      return "cpp";
    case ".rs":
      return "rust";
    case ".py":
    case ".pyi":
      return "python";
    case ".ts":
      return "typescript";
    case ".tsx":
      return "typescriptreact";
    case ".js":
      return "javascript";
    case ".go":
      return "go";
    default:
      return "plaintext";
  }
}

export function resolveLspCommand(
  server: LspServerKind,
  extraArgs?: string[],
): string[] {
  let cmd: string[];
  if (server === "clangd") {
    const bin = Bun.which("clangd");
    if (!bin) throw new Error("LSP binary not found in PATH: clangd");
    cmd = [bin, "--log=error", "--background-index=false"];
  } else if (server === "rust-analyzer") {
    const bin = Bun.which("rust-analyzer");
    if (!bin) throw new Error("LSP binary not found in PATH: rust-analyzer");
    cmd = [bin];
  } else if (server === "ty" || server === "ty server") {
    const bin = Bun.which("ty");
    if (!bin) throw new Error("LSP binary not found in PATH: ty");
    cmd = [bin, "server"];
  } else {
    throw new Error(`Unsupported LSP server: ${String(server)}`);
  }
  return extraArgs ? [...cmd, ...extraArgs] : cmd;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.length === 0) return b;
  if (b.length === 0) return a;
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, 0 + a.length);
  return out;
}

function findHeaderEnd(buf: Uint8Array): number {
  for (let i = 0; i <= buf.length - 4; i++) {
    if (
      buf[i] === 13 &&
      buf[i + 1] === 10 &&
      buf[i + 2] === 13 &&
      buf[i + 3] === 10
    ) {
      return i;
    }
  }
  return -1;
}

function extractHoverText(contents: unknown): string {
  if (typeof contents === "string") return contents;
  if (Array.isArray(contents)) {
    return contents
      .map((item) => extractHoverText(item))
      .filter(Boolean)
      .join("\n\n");
  }
  if (contents && typeof contents === "object") {
    const obj = contents as Record<string, unknown>;
    if (typeof obj.value === "string") return obj.value;
  }
  return "";
}

function normalizeSymbols(raw: unknown, uri?: string): LspSymbol[] {
  if (!Array.isArray(raw)) return [];
  const out: LspSymbol[] = [];

  const visit = (item: unknown, containerName?: string): void => {
    if (!item || typeof item !== "object") return;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name : "";
    const kind = typeof obj.kind === "number" ? obj.kind : 0;
    const kindName = SYMBOL_KIND_NAMES[kind] ?? "Unknown";

    if (obj.range && typeof obj.range === "object") {
      // Hierarchical DocumentSymbol
      const sel = (obj.selectionRange ?? obj.range) as LspRange;
      const full = obj.range as LspRange;
      out.push({
        name,
        kind,
        kindName,
        detail: typeof obj.detail === "string" ? obj.detail : undefined,
        line: (sel.start?.line ?? 0) + 1,
        character: (sel.start?.character ?? 0) + 1,
        endLine: (full.end?.line ?? sel.end?.line ?? 0) + 1,
        endCharacter: (full.end?.character ?? sel.end?.character ?? 0) + 1,
        uri,
        containerName,
      });
      if (Array.isArray(obj.children)) {
        for (const child of obj.children) {
          visit(child, name);
        }
      }
      return;
    }

    if (obj.location && typeof obj.location === "object") {
      // Flat SymbolInformation
      const loc = obj.location as LspLocation;
      out.push({
        name,
        kind,
        kindName,
        line: (loc.range?.start?.line ?? 0) + 1,
        character: (loc.range?.start?.character ?? 0) + 1,
        endLine: (loc.range?.end?.line ?? 0) + 1,
        endCharacter: (loc.range?.end?.character ?? 0) + 1,
        uri: loc.uri ?? uri,
        containerName:
          typeof obj.containerName === "string"
            ? obj.containerName
            : containerName,
      });
    }
  };

  for (const item of raw) visit(item);
  return out;
}

function normalizeLocations(raw: unknown): LspLocation[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  const out: LspLocation[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.uri === "string" &&
      obj.range &&
      typeof obj.range === "object"
    ) {
      out.push({ uri: obj.uri, range: obj.range as LspRange });
    } else if (typeof obj.targetUri === "string" && obj.targetSelectionRange) {
      out.push({
        uri: obj.targetUri,
        range: obj.targetSelectionRange as LspRange,
      });
    }
  }
  return out;
}

export class LspClient {
  readonly server: LspServerKind;
  readonly cwd: string;
  readonly requestTimeoutMs: number;
  private readonly extraArgs?: string[];
  private proc: Bun.Subprocess<"pipe", "pipe", "pipe"> | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();
  private diagnostics = new Map<string, LspDiagnostic[]>();
  private diagWaiters = new Map<
    string,
    Array<(diags: LspDiagnostic[]) => void>
  >();
  private stderrChunks: string[] = [];
  private closed = false;
  private readLoopDone: Promise<void> | null = null;
  private readonly encoder = new TextEncoder();
  private readonly decoder = new TextDecoder();

  constructor(opts: LspClientOptions) {
    this.server = opts.server;
    this.cwd = resolve(opts.cwd ?? process.cwd());
    this.extraArgs = opts.args;
    this.requestTimeoutMs = opts.requestTimeoutMs ?? 15_000;
  }

  get stderr(): string {
    return this.stderrChunks.join("");
  }

  async start(): Promise<void> {
    if (this.proc) return;
    this.closed = false;
    const cmd = resolveLspCommand(this.server, this.extraArgs);
    this.proc = Bun.spawn(cmd, {
      cwd: this.cwd,
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    });

    this.readLoopDone = this.pumpStdout(this.proc.stdout);
    void this.pumpStderr(this.proc.stderr);
  }

  private async pumpStderr(stream: ReadableStream<Uint8Array>): Promise<void> {
    const reader = stream.getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          this.stderrChunks.push(this.decoder.decode(value, { stream: true }));
          if (this.stderrChunks.length > 128) this.stderrChunks.shift();
        }
      }
    } catch {
      // Stream closed on process exit.
    } finally {
      reader.releaseLock();
    }
  }

  private async pumpStdout(stream: ReadableStream<Uint8Array>): Promise<void> {
    const reader = stream.getReader();
    let buffer: Uint8Array = new Uint8Array(0);
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value && value.length > 0) {
          buffer = concatBytes(buffer, value);
          buffer = this.drainBuffer(buffer);
        }
      }
    } catch {
      // Stream closed on shutdown.
    } finally {
      reader.releaseLock();
      for (const [id, req] of this.pending) {
        clearTimeout(req.timer);
        req.reject(
          new Error(
            `LSP server '${this.server}' closed before replying to ${req.method} (#${id})`,
          ),
        );
      }
      this.pending.clear();
    }
  }

  private drainBuffer(buffer: Uint8Array): Uint8Array {
    let cur = buffer;
    while (true) {
      const headerEnd = findHeaderEnd(cur);
      if (headerEnd === -1) return cur;

      const headerText = this.decoder.decode(cur.subarray(0, headerEnd));
      const match = /Content-Length:\s*(\d+)/i.exec(headerText);
      if (!match?.[1]) {
        cur = cur.subarray(headerEnd + 4);
        continue;
      }
      const contentLength = Number.parseInt(match[1], 10);
      const bodyStart = headerEnd + 4;
      const bodyEnd = bodyStart + contentLength;
      if (cur.length < bodyEnd) return cur;

      const bodyBytes = cur.subarray(bodyStart, bodyEnd);
      cur = cur.subarray(bodyEnd);

      try {
        const msg = JSON.parse(
          this.decoder.decode(bodyBytes),
        ) as JsonRpcMessage;
        this.handleMessage(msg);
      } catch {
        // Ignore malformed frame and continue draining.
      }
    }
  }

  private handleMessage(msg: JsonRpcMessage): void {
    // Response to our request
    if (msg.id !== undefined && msg.method === undefined) {
      const idNum = typeof msg.id === "number" ? msg.id : Number(msg.id);
      const req = this.pending.get(idNum);
      if (req) {
        this.pending.delete(idNum);
        clearTimeout(req.timer);
        if (msg.error) {
          req.reject(
            new Error(
              `LSP ${req.method} error (${msg.error.code}): ${msg.error.message}`,
            ),
          );
        } else {
          req.resolve(msg.result);
        }
      }
      return;
    }

    // Server-to-client request: reply immediately so servers never deadlock
    if (msg.id !== undefined && msg.method !== undefined) {
      let result: unknown = null;
      if (msg.method === "workspace/configuration") {
        const params = msg.params as { items?: unknown[] } | undefined;
        result = Array.isArray(params?.items)
          ? params.items.map(() => ({}))
          : [];
      }
      this.writeFrame({ jsonrpc: "2.0", id: msg.id, result });
      return;
    }

    // Server notification
    if (
      msg.method === "textDocument/publishDiagnostics" &&
      msg.params &&
      typeof msg.params === "object"
    ) {
      const params = msg.params as {
        uri?: string;
        diagnostics?: LspDiagnostic[];
      };
      if (typeof params.uri === "string" && Array.isArray(params.diagnostics)) {
        this.diagnostics.set(params.uri, params.diagnostics);
        const waiters = this.diagWaiters.get(params.uri);
        if (waiters) {
          this.diagWaiters.delete(params.uri);
          for (const resolveWaiter of waiters)
            resolveWaiter(params.diagnostics);
        }
      }
    }
  }

  private writeFrame(payload: JsonRpcMessage): void {
    if (!this.proc || this.closed) {
      throw new Error(`LSP client '${this.server}' is not running`);
    }
    const body = this.encoder.encode(JSON.stringify(payload));
    const header = this.encoder.encode(
      `Content-Length: ${body.byteLength}\r\n\r\n`,
    );
    const frame = concatBytes(header, body);
    this.proc.stdin.write(frame);
  }

  private sendRequest<T>(method: string, params: unknown): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolveReq, rejectReq) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        rejectReq(
          new Error(
            `LSP request '${method}' timed out after ${this.requestTimeoutMs}ms`,
          ),
        );
      }, this.requestTimeoutMs);

      this.pending.set(id, {
        resolve: (value) => resolveReq(value as T),
        reject: rejectReq,
        timer,
        method,
      });

      try {
        this.writeFrame({ jsonrpc: "2.0", id, method, params });
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        rejectReq(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  private sendNotification(method: string, params: unknown): void {
    this.writeFrame({ jsonrpc: "2.0", method, params });
  }

  async initialize(rootUri: string): Promise<LspInitializeResult> {
    if (!this.proc) await this.start();
    const res = await this.sendRequest<LspInitializeResult>("initialize", {
      processId: process.pid,
      clientInfo: { name: "yoyo-headless-ide", version: "0.2.0" },
      rootUri,
      workspaceFolders: [{ uri: rootUri, name: "workspace" }],
      capabilities: {
        textDocument: {
          synchronization: { dynamicRegistration: false, didSave: true },
          documentSymbol: {
            dynamicRegistration: false,
            hierarchicalDocumentSymbolSupport: true,
          },
          hover: {
            dynamicRegistration: false,
            contentFormat: ["markdown", "plaintext"],
          },
          definition: {
            dynamicRegistration: false,
            linkSupport: true,
          },
          publishDiagnostics: {
            relatedInformation: true,
          },
        },
        workspace: {
          workspaceFolders: true,
          configuration: true,
        },
      },
    });
    this.sendNotification("initialized", {});
    return res;
  }

  async didOpen(
    uri: string,
    languageId: string,
    text: string,
    version = 1,
  ): Promise<void> {
    this.sendNotification("textDocument/didOpen", {
      textDocument: { uri, languageId, version, text },
    });
  }

  async didClose(uri: string): Promise<void> {
    this.sendNotification("textDocument/didClose", {
      textDocument: { uri },
    });
  }

  async documentSymbols(uri: string): Promise<LspSymbol[]> {
    const raw = await this.sendRequest<unknown>("textDocument/documentSymbol", {
      textDocument: { uri },
    });
    return normalizeSymbols(raw, uri);
  }

  async hover(
    uri: string,
    line: number,
    character: number,
  ): Promise<LspHoverResult | null> {
    const raw = await this.sendRequest<Record<string, unknown> | null>(
      "textDocument/hover",
      {
        textDocument: { uri },
        position: { line, character },
      },
    );
    if (!raw) return null;
    return {
      contents: extractHoverText(raw.contents),
      range: raw.range as LspRange | undefined,
    };
  }

  async definition(
    uri: string,
    line: number,
    character: number,
  ): Promise<LspLocation[]> {
    const raw = await this.sendRequest<unknown>("textDocument/definition", {
      textDocument: { uri },
      position: { line, character },
    });
    return normalizeLocations(raw);
  }

  async getDiagnostics(uri: string, waitMs = 350): Promise<LspDiagnostic[]> {
    const existing = this.diagnostics.get(uri);
    if (existing !== undefined) return existing;
    if (waitMs <= 0) return [];

    return new Promise<LspDiagnostic[]>((resolveWait) => {
      const timer = setTimeout(() => {
        const list = this.diagWaiters.get(uri);
        if (list) {
          const filtered = list.filter((fn) => fn !== onDiag);
          if (filtered.length === 0) this.diagWaiters.delete(uri);
          else this.diagWaiters.set(uri, filtered);
        }
        resolveWait(this.diagnostics.get(uri) ?? []);
      }, waitMs);

      const onDiag = (diags: LspDiagnostic[]) => {
        clearTimeout(timer);
        resolveWait(diags);
      };

      const existingWaiters = this.diagWaiters.get(uri) ?? [];
      existingWaiters.push(onDiag);
      this.diagWaiters.set(uri, existingWaiters);
    });
  }

  async shutdown(): Promise<void> {
    if (!this.proc || this.closed) return;
    const proc = this.proc;
    try {
      await Promise.race([
        this.sendRequest<null>("shutdown", null),
        new Promise<null>((r) => setTimeout(() => r(null), 2000)),
      ]);
      this.sendNotification("exit", null);
    } catch {
      // Proceed to forced termination if server already exited.
    }
    this.closed = true;
    try {
      proc.stdin.end();
    } catch {
      // Ignore already-closed stdin.
    }
    await Promise.race([
      proc.exited,
      new Promise<void>((r) => setTimeout(r, 1000)),
    ]);
    if (proc.exitCode === null) {
      proc.kill("SIGKILL");
      await proc.exited;
    }
    if (this.readLoopDone) {
      await Promise.race([
        this.readLoopDone,
        new Promise<void>((r) => setTimeout(r, 500)),
      ]);
    }
    this.proc = null;
  }
}

export async function queryLspFileSymbols(
  server: LspServerKind,
  rootDir: string,
  filePath: string,
  opts?: {
    hover?: LspPosition;
    definition?: LspPosition;
    includeDiagnostics?: boolean;
    requestTimeoutMs?: number;
  },
): Promise<{
  server: LspServerKind;
  file: string;
  uri: string;
  languageId: string;
  symbols: LspSymbol[];
  hover?: LspHoverResult | null;
  definition?: LspLocation[];
  diagnostics?: LspDiagnostic[];
}> {
  const absRoot = resolve(rootDir);
  const absFile = resolve(absRoot, filePath);
  if (!existsSync(absFile)) {
    throw new Error(`File not found: ${filePath}`);
  }
  const uri = filePathToUri(absFile);
  const languageId = inferLanguageId(absFile);
  const text = readFileSync(absFile, "utf8");

  const client = new LspClient({
    server,
    cwd: absRoot,
    requestTimeoutMs: opts?.requestTimeoutMs ?? 20_000,
  });
  await client.start();
  try {
    await client.initialize(filePathToUri(absRoot));
    await client.didOpen(uri, languageId, text);
    const symbols = await client.documentSymbols(uri);
    const hoverRes = opts?.hover
      ? await client.hover(uri, opts.hover.line, opts.hover.character)
      : undefined;
    const defRes = opts?.definition
      ? await client.definition(
          uri,
          opts.definition.line,
          opts.definition.character,
        )
      : undefined;
    const diagnostics = opts?.includeDiagnostics
      ? await client.getDiagnostics(uri, 400)
      : undefined;
    return {
      server,
      file: filePath,
      uri,
      languageId,
      symbols,
      ...(hoverRes !== undefined ? { hover: hoverRes } : {}),
      ...(defRes !== undefined ? { definition: defRes } : {}),
      ...(diagnostics !== undefined ? { diagnostics } : {}),
    };
  } finally {
    await client.shutdown();
  }
}
