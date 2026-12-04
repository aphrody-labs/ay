import { afterEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

// Provide minimal cloudflare:* runtime shims when running inside Bun test runner
class MockDurableObject {
  readonly ctx: unknown;
  readonly env: unknown;
  constructor(ctx: unknown, env: unknown) {
    this.ctx = ctx;
    this.env = env;
  }
}

class MockRpcTarget {}
class MockWorkerEntrypoint {}
class MockWorkflowEntrypoint {}
class MockEmailMessage {}

mock.module("cloudflare:workers", () => ({
  DurableObject: MockDurableObject,
  RpcTarget: MockRpcTarget,
  WorkerEntrypoint: MockWorkerEntrypoint,
  WorkflowEntrypoint: MockWorkflowEntrypoint,
  exports: {},
}));

mock.module("cloudflare:email", () => ({
  EmailMessage: MockEmailMessage,
}));

const { default: worker } = await import("../src/index.ts");
const { generateRandomTokenHex, parseReleaseKey, timingSafeEqualStrings, validatePublicHttpsUrl } =
  await import("../src/security.ts");

const EDGE_ROOT = resolve(import.meta.dir, "..");
const TEST_SECRET = "test-deploy-secret-value-for-unit-tests-only";

interface MockContext {
  ctx: ExecutionContext;
  waitUntilCalls: Promise<unknown>[];
  drain: () => Promise<void>;
}

function createMockCtx(): MockContext {
  const waitUntilCalls: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      waitUntilCalls.push(Promise.resolve(promise));
    },
    passThroughOnException() {
      throw new Error("passThroughOnException must never be called");
    },
    props: {},
  } as unknown as ExecutionContext;
  return {
    ctx,
    waitUntilCalls,
    drain: async () => {
      await Promise.all(waitUntilCalls);
    },
  };
}

interface StoredObject {
  key: string;
  bytes: Uint8Array;
  httpEtag: string;
  contentType: string;
  cacheControl?: string;
}

function createMockEnv(overrides: Partial<Record<keyof Env, unknown>> = {}) {
  const store = new Map<string, StoredObject>();
  const aiCalls: Array<{ model: string; input: unknown }> = [];
  const browserCalls: Array<{ action: string; options: unknown }> = [];
  const agentFetches: Array<{ id: string; url: string }> = [];
  let cancelledBodies = 0;

  const r2 = {
    async get(key: string) {
      const item = store.get(key);
      if (!item) return null;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(item.bytes);
          controller.close();
        },
        cancel() {
          cancelledBodies += 1;
        },
      });
      return {
        key: item.key,
        size: item.bytes.byteLength,
        httpEtag: item.httpEtag,
        body,
        writeHttpMetadata(headers: Headers) {
          headers.set("Content-Type", item.contentType);
          if (item.cacheControl) headers.set("Cache-Control", item.cacheControl);
        },
      };
    },
    async head(key: string) {
      const item = store.get(key);
      if (!item) return null;
      return {
        key: item.key,
        size: item.bytes.byteLength,
        httpEtag: item.httpEtag,
        writeHttpMetadata(headers: Headers) {
          headers.set("Content-Type", item.contentType);
          if (item.cacheControl) headers.set("Cache-Control", item.cacheControl);
        },
      };
    },
    async put(
      key: string,
      value: ReadableStream<Uint8Array> | Uint8Array | string,
      opts?: { httpMetadata?: { contentType?: string; cacheControl?: string } },
    ) {
      const bytes =
        value instanceof Uint8Array
          ? value
          : typeof value === "string"
            ? new TextEncoder().encode(value)
            : new Uint8Array(await new Response(value).arrayBuffer());
      const httpEtag = `"etag-${key}-${bytes.byteLength}"`;
      store.set(key, {
        key,
        bytes,
        httpEtag,
        contentType: opts?.httpMetadata?.contentType ?? "application/octet-stream",
        cacheControl: opts?.httpMetadata?.cacheControl,
      });
      return { key, size: bytes.byteLength, httpEtag };
    },
  };

  const ai = {
    async run(model: string, input: unknown) {
      aiCalls.push({ model, input });
      return { response: "ay-edge concise reply" };
    },
  };

  const browser = {
    async quickAction(action: string, options: unknown) {
      browserCalls.push({ action, options });
      return Response.json({
        success: true,
        result: "# Rendered Markdown",
        meta: { title: "Example" },
      });
    },
  };

  const assets = {
    async fetch(request: Request) {
      const url = new URL(request.url);
      if (url.pathname === "/" || url.pathname === "/index.html") {
        return new Response("<!doctype html><title>ay-edge</title>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }
      return new Response("Asset not found", { status: 404 });
    },
  };

  const agentNamespace = {
    idFromName(name: string) {
      return { name, toString: () => `do:${name}` };
    },
    get(id: { name: string }) {
      return {
        async fetch(req: Request) {
          agentFetches.push({ id: id.name, url: req.url });
          return Response.json({ ok: true, agent: "AyEdgeAgent", instance: id.name });
        },
      };
    },
  };

  const env = {
    AY_RELEASES: r2,
    BROWSER: browser,
    AI: ai,
    ASSETS: assets,
    AyEdgeAgent: agentNamespace,
    AY_EDGE_ENV: "production",
    AY_RELEASE_CHANNEL: "canary",
    AY_AI_MODEL: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    AY_DEPLOY_SECRET: TEST_SECRET,
    ...overrides,
  } as unknown as Env;

  return {
    env,
    store,
    aiCalls,
    browserCalls,
    agentFetches,
    getCancelledBodies: () => cancelledBodies,
  };
}

function assertIsolationHeaders(res: Response): void {
  expect(res.headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
  expect(res.headers.get("Cross-Origin-Embedder-Policy")).toBe("require-corp");
  expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
  expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(res.headers.get("X-Request-Id")).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  );
}

describe("ay-edge Cloudflare Worker", () => {
  const originalLog = console.log;
  const originalError = console.error;

  afterEach(() => {
    console.log = originalLog;
    console.error = originalError;
  });

  test("GET /health emits COOP/COEP headers, binding status, and structured JSON logs via ctx.waitUntil", async () => {
    const logs: string[] = [];
    console.log = (line: string) => logs.push(String(line));

    const { env } = createMockEnv();
    const { ctx, waitUntilCalls, drain } = createMockCtx();
    const res = await worker.fetch(new Request("https://edge.ay.dev/health"), env, ctx);
    await drain();

    expect(res.status).toBe(200);
    assertIsolationHeaders(res);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.service).toBe("ay-edge");
    expect(body.env).toBe("production");
    expect(body.channel).toBe("canary");
    expect(body.bindings).toEqual({
      releases: true,
      ai: true,
      browser: true,
      agent: true,
    });
    expect(waitUntilCalls.length).toBeGreaterThanOrEqual(1);
    expect(logs.length).toBeGreaterThanOrEqual(1);
    const parsedLog = JSON.parse(logs[0]!) as Record<string, unknown>;
    expect(parsedLog.event).toBe("http.request");
    expect(parsedLog.status).toBe(200);
    expect(parsedLog.path).toBe("/health");
  });

  test("GET /json/version exposes Kitesurf-compatible discovery metadata with COOP/COEP", async () => {
    console.log = () => {};
    const { env } = createMockEnv();
    const { ctx, drain } = createMockCtx();
    const res = await worker.fetch(new Request("https://edge.ay.dev/json/version"), env, ctx);
    await drain();

    expect(res.status).toBe(200);
    assertIsolationHeaders(res);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.Browser).toBe("ay-edge/canary");
    expect(body["Protocol-Version"]).toBe("1.3");
    expect(body.AgentEndpoint).toBe("https://edge.ay.dev/agents/ay-edge-agent/default");
  });

  test("R2 releases lifecycle: PUT auth, GET streaming + ETag 304, HEAD, 404, and traversal rejection", async () => {
    console.log = () => {};
    const { env, getCancelledBodies } = createMockEnv();
    const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

    // Unauthorized PUT fails with 401
    {
      const { ctx, drain } = createMockCtx();
      const unauth = await worker.fetch(
        new Request("https://edge.ay.dev/releases/v2026/ay_core.wasm", {
          method: "PUT",
          body: wasmBytes,
        }),
        env,
        ctx,
      );
      await drain();
      expect(unauth.status).toBe(401);
      assertIsolationHeaders(unauth);
    }

    // Wrong Bearer token fails with 401
    {
      const { ctx, drain } = createMockCtx();
      const wrong = await worker.fetch(
        new Request("https://edge.ay.dev/releases/v2026/ay_core.wasm", {
          method: "PUT",
          headers: { Authorization: "Bearer wrong-token" },
          body: wasmBytes,
        }),
        env,
        ctx,
      );
      await drain();
      expect(wrong.status).toBe(401);
    }

    // Authorized PUT uploads stream into R2
    let uploadedEtag = "";
    {
      const { ctx, drain } = createMockCtx();
      const putRes = await worker.fetch(
        new Request("https://edge.ay.dev/releases/v2026/ay_core.wasm", {
          method: "PUT",
          headers: { Authorization: `Bearer ${TEST_SECRET}` },
          body: wasmBytes,
        }),
        env,
        ctx,
      );
      await drain();
      expect(putRes.status).toBe(201);
      assertIsolationHeaders(putRes);
      const data = (await putRes.json()) as { ok: boolean; key: string; size: number; etag: string };
      expect(data.ok).toBe(true);
      expect(data.key).toBe("v2026/ay_core.wasm");
      expect(data.size).toBe(8);
      uploadedEtag = data.etag;
    }

    // HEAD returns metadata without body
    {
      const { ctx, drain } = createMockCtx();
      const headRes = await worker.fetch(
        new Request("https://edge.ay.dev/releases/v2026/ay_core.wasm", { method: "HEAD" }),
        env,
        ctx,
      );
      await drain();
      expect(headRes.status).toBe(200);
      expect(headRes.headers.get("Content-Type")).toBe("application/wasm");
      expect(headRes.headers.get("Content-Length")).toBe("8");
      expect(headRes.headers.get("ETag")).toBe(uploadedEtag);
      assertIsolationHeaders(headRes);
    }

    // GET streams WASM bytes directly with COOP/COEP headers
    {
      const { ctx, drain } = createMockCtx();
      const getRes = await worker.fetch(
        new Request("https://edge.ay.dev/releases/v2026/ay_core.wasm"),
        env,
        ctx,
      );
      await drain();
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get("Content-Type")).toBe("application/wasm");
      expect(getRes.headers.get("ETag")).toBe(uploadedEtag);
      assertIsolationHeaders(getRes);
      const got = new Uint8Array(await getRes.arrayBuffer());
      expect(Array.from(got)).toEqual(Array.from(wasmBytes));
    }

    // Conditional GET with matching If-None-Match returns 304 and cancels R2 body
    {
      const { ctx, drain } = createMockCtx();
      const notMod = await worker.fetch(
        new Request("https://edge.ay.dev/releases/v2026/ay_core.wasm", {
          headers: { "If-None-Match": uploadedEtag },
        }),
        env,
        ctx,
      );
      await drain();
      expect(notMod.status).toBe(304);
      assertIsolationHeaders(notMod);
      expect(getCancelledBodies()).toBe(1);
    }

    // Missing artifact returns 404 (nullable R2 get)
    {
      const { ctx, drain } = createMockCtx();
      const missing = await worker.fetch(
        new Request("https://edge.ay.dev/releases/does-not-exist.wasm"),
        env,
        ctx,
      );
      await drain();
      expect(missing.status).toBe(404);
      assertIsolationHeaders(missing);
    }

    // Path traversal rejected with 400
    {
      const { ctx, drain } = createMockCtx();
      const bad = await worker.fetch(
        new Request("https://edge.ay.dev/releases/..%2F..%2Fetc%2Fpasswd"),
        env,
        ctx,
      );
      await drain();
      expect(bad.status).toBe(400);
    }
  });

  test("AI and Browser bindings require Bearer auth and invoke native bindings directly", async () => {
    console.log = () => {};
    const { env, aiCalls, browserCalls } = createMockEnv();

    // AI unauthorized -> 401
    {
      const { ctx, drain } = createMockCtx();
      const res = await worker.fetch(
        new Request("https://edge.ay.dev/api/ai/complete", {
          method: "POST",
          body: JSON.stringify({ prompt: "ping" }),
        }),
        env,
        ctx,
      );
      await drain();
      expect(res.status).toBe(401);
    }

    // AI authorized -> 200
    {
      const { ctx, drain } = createMockCtx();
      const res = await worker.fetch(
        new Request("https://edge.ay.dev/api/ai/complete", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${TEST_SECRET}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ prompt: "Summarize ay-edge" }),
        }),
        env,
        ctx,
      );
      await drain();
      expect(res.status).toBe(200);
      assertIsolationHeaders(res);
      expect(aiCalls.length).toBe(1);
      expect(aiCalls[0]?.model).toBe("@cf/meta/llama-3.3-70b-instruct-fp8-fast");
    }

    // Browser status
    {
      const { ctx, drain } = createMockCtx();
      const res = await worker.fetch(new Request("https://edge.ay.dev/api/browser/status"), env, ctx);
      await drain();
      expect(res.status).toBe(200);
      const data = (await res.json()) as { browserBinding: boolean };
      expect(data.browserBinding).toBe(true);
    }

    // Browser markdown rejects private URLs
    {
      const { ctx, drain } = createMockCtx();
      const res = await worker.fetch(
        new Request("https://edge.ay.dev/api/browser/markdown", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${TEST_SECRET}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ url: "https://127.0.0.1/internal" }),
        }),
        env,
        ctx,
      );
      await drain();
      expect(res.status).toBe(400);
    }

    // Browser markdown invokes BROWSER.quickAction for public https URL
    {
      const { ctx, drain } = createMockCtx();
      const res = await worker.fetch(
        new Request("https://edge.ay.dev/api/browser/markdown", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${TEST_SECRET}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ url: "https://developers.cloudflare.com/workers/" }),
        }),
        env,
        ctx,
      );
      await drain();
      expect(res.status).toBe(200);
      assertIsolationHeaders(res);
      expect(browserCalls.length).toBe(1);
      expect(browserCalls[0]?.action).toBe("markdown");
    }
  });

  test("Agents SDK route /agents/ay-edge-agent/default dispatches to AyEdgeAgent DO with COOP/COEP", async () => {
    console.log = () => {};
    const { env, agentFetches } = createMockEnv();
    const { ctx, drain } = createMockCtx();

    const res = await worker.fetch(
      new Request("https://edge.ay.dev/agents/ay-edge-agent/default/status"),
      env,
      ctx,
    );
    await drain();

    expect(res.status).toBe(200);
    assertIsolationHeaders(res);
    expect(agentFetches.length).toBe(1);
    expect(agentFetches[0]?.id).toBe("default");
    const data = (await res.json()) as { ok: boolean; agent: string; instance: string };
    expect(data).toEqual({ ok: true, agent: "AyEdgeAgent", instance: "default" });
  });

  test("GET /.well-known/agent-skills/index.json and /api/registry/public serve the real Aphrody registry", async () => {
    console.log = () => {};
    const { env } = createMockEnv();

    // Agent skills discovery index
    {
      const { ctx, drain } = createMockCtx();
      const res = await worker.fetch(
        new Request("https://edge.ay.dev/.well-known/agent-skills/index.json"),
        env,
        ctx,
      );
      await drain();
      expect(res.status).toBe(200);
      assertIsolationHeaders(res);
      expect(res.headers.get("Cache-Control")).toBe("public, max-age=300");
      const body = (await res.json()) as {
        $schema: string;
        counts: { skills: number; plugins: number; dynamicPlugins: number; packages: number; templates: number };
        skills: Array<{ name: string; digest: string }>;
        plugins: Array<{ id: string; dynamic: boolean }>;
      };
      expect(body.$schema).toBe("https://schemas.agentskills.io/discovery/0.2.0/schema.json");
      expect(body.counts.skills).toBeGreaterThanOrEqual(70);
      expect(body.counts.dynamicPlugins).toBeGreaterThanOrEqual(5);
      expect(body.skills.some((s) => s.name === "bun-api" && s.digest.startsWith("sha256:"))).toBe(true);
      expect(body.plugins.some((p) => p.id === "ay_boa" && p.dynamic)).toBe(true);
    }

    // Filtered /api/registry/public query
    {
      const { ctx, drain } = createMockCtx();
      const res = await worker.fetch(
        new Request("https://edge.ay.dev/api/registry/public?section=plugins&q=ay_gpui"),
        env,
        ctx,
      );
      await drain();
      expect(res.status).toBe(200);
      assertIsolationHeaders(res);
      const body = (await res.json()) as { count: number; plugins: Array<{ id: string }> };
      expect(body.count).toBe(1);
      expect(body.plugins[0]?.id).toBe("ay_gpui");
    }
  });

  test("Workers Static Assets fallback serves index.html with COOP/COEP headers", async () => {
    console.log = () => {};
    const { env } = createMockEnv();
    const { ctx, drain } = createMockCtx();

    const res = await worker.fetch(new Request("https://edge.ay.dev/"), env, ctx);
    await drain();

    expect(res.status).toBe(200);
    assertIsolationHeaders(res);
    expect(await res.text()).toContain("ay-edge");
  });

  test("Unhandled errors return 500 JSON with structured console.error (never passThroughOnException)", async () => {
    const errors: string[] = [];
    console.log = () => {};
    console.error = (line: string) => errors.push(String(line));

    const { env } = createMockEnv({
      AY_RELEASES: {
        get: () => Promise.reject(new Error("simulated release backend failure")),
      },
    });
    const { ctx, drain } = createMockCtx();

    const res = await worker.fetch(new Request("https://edge.ay.dev/releases/v1/boom.wasm"), env, ctx);
    await drain();

    expect(res.status).toBe(500);
    assertIsolationHeaders(res);
    const body = (await res.json()) as { error: string; requestId: string };
    expect(body.error).toBe("Internal server error");
    expect(body.requestId).toBeTruthy();
    expect(errors.length).toBe(1);
    const parsedErr = JSON.parse(errors[0]!) as Record<string, unknown>;
    expect(parsedErr.event).toBe("http.unhandled_error");
    expect(parsedErr.error).toBe("simulated release backend failure");
  });

  test("Web Crypto constant-time comparison and key/URL validators", async () => {
    expect(await timingSafeEqualStrings("abc123", "abc123")).toBe(true);
    expect(await timingSafeEqualStrings("abc123", "abc124")).toBe(false);
    expect(await timingSafeEqualStrings("short", "much-longer-secret")).toBe(false);
    expect(generateRandomTokenHex(32)).toMatch(/^[0-9a-f]{64}$/);
    expect(parseReleaseKey("v1/ay.wasm")).toBe("v1/ay.wasm");
    expect(parseReleaseKey("../escape.wasm")).toBeNull();
    expect(validatePublicHttpsUrl("https://cloudflare.com")?.hostname).toBe("cloudflare.com");
    expect(validatePublicHttpsUrl("http://cloudflare.com")).toBeNull();
    expect(validatePublicHttpsUrl("https://localhost:8787")).toBeNull();
  });

  test("Cloudflare workers-best-practices config and generated type contract", () => {
    const rawConfig = readFileSync(join(EDGE_ROOT, "wrangler.jsonc"), "utf8");
    const cfg = Bun.JSONC.parse(rawConfig) as Record<string, unknown>;
    expect(cfg.name).toBe("ay-edge");
    expect(cfg.compatibility_date).toBe("2026-12-02");
    expect(cfg.compatibility_flags).toEqual(["nodejs_compat"]);
    expect(cfg.placement).toEqual({ mode: "smart" });
    expect(cfg.upload_source_maps).toBe(true);
    const obs = cfg.observability as {
      enabled: boolean;
      head_sampling_rate: number;
      traces: { enabled: boolean; head_sampling_rate: number };
    };
    expect(obs.enabled).toBe(true);
    expect(obs.head_sampling_rate).toBe(0.1);
    expect(obs.traces.enabled).toBe(true);
    expect(obs.traces.head_sampling_rate).toBe(0.05);
    expect(cfg.r2_buckets).toEqual([{ binding: "AY_RELEASES", bucket_name: "ay-releases" }]);
    expect(cfg.ai).toEqual({ binding: "AI" });
    expect(cfg.browser).toEqual({ binding: "BROWSER" });

    const generatedTypes = readFileSync(join(EDGE_ROOT, "worker-configuration.d.ts"), "utf8");
    expect(generatedTypes).toContain("Generated by Wrangler by running `wrangler types");
    expect(generatedTypes).toContain("AY_RELEASES: R2Bucket;");
    expect(generatedTypes).toContain("BROWSER: BrowserRun;");
    expect(generatedTypes).toContain("AI: Ai;");
    expect(generatedTypes).toContain("AyEdgeAgent: DurableObjectNamespace<import(\"./src/index\").AyEdgeAgent>;");

    for (const file of ["src/index.ts", "src/agent.ts", "src/headers.ts", "src/security.ts", "src/log.ts", "src/registry.ts"]) {
      const src = readFileSync(join(EDGE_ROOT, file), "utf8");
      expect(src).not.toMatch(/\binterface\s+Env\b/);
      expect(src).not.toContain("Math.random(");
      expect(src).not.toContain("passThroughOnException");
      expect(src).not.toContain("<!doctype html");
    }
  });
});
