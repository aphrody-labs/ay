import { routeAgentRequest } from "agents";
import {
  CROSS_ORIGIN_ISOLATION_HEADERS,
  jsonResponse,
  withIsolationHeaders,
} from "./headers.ts";
import { logError, logInfo } from "./log.ts";
import { filterPublicRegistry, PUBLIC_REGISTRY } from "./registry.ts";
import {
  generateRequestId,
  parseReleaseKey,
  validatePublicHttpsUrl,
  verifyBearerSecret,
} from "./security.ts";

export { AyEdgeAgent } from "./agent.ts";

const MAX_JSON_BODY_BYTES = 16 * 1024;
const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";
const REGISTRY_CACHE_CONTROL = "public, max-age=300";

function inferContentType(key: string): string {
  if (key.endsWith(".wasm")) return "application/wasm";
  if (key.endsWith(".wgsl")) return "text/wgsl; charset=utf-8";
  if (key.endsWith(".js") || key.endsWith(".mjs"))
    return "text/javascript; charset=utf-8";
  if (key.endsWith(".json")) return "application/json; charset=utf-8";
  if (key.endsWith(".css")) return "text/css; charset=utf-8";
  if (key.endsWith(".html")) return "text/html; charset=utf-8";
  if (key.endsWith(".tar.zst") || key.endsWith(".zst"))
    return "application/zstd";
  return "application/octet-stream";
}

async function readBoundedJson(
  request: Request,
): Promise<Record<string, unknown> | null> {
  const lengthHeader = request.headers.get("Content-Length");
  if (lengthHeader !== null && Number(lengthHeader) > MAX_JSON_BODY_BYTES) {
    return null;
  }
  const text = await request.text();
  if (text.length === 0 || text.length > MAX_JSON_BODY_BYTES) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function handleReleaseRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  key: string,
  requestId: string,
): Promise<Response> {
  if (request.method === "PUT") {
    const authorized = await verifyBearerSecret(request, env.AY_DEPLOY_SECRET);
    if (!authorized) {
      return jsonResponse({ error: "Unauthorized" }, requestId, 401);
    }
    if (!request.body) {
      return jsonResponse(
        { error: "Missing release artifact body" },
        requestId,
        400,
      );
    }
    const contentType =
      request.headers.get("Content-Type") ?? inferContentType(key);
    const stored = await env.AY_RELEASES.put(key, request.body, {
      httpMetadata: {
        contentType,
        cacheControl: IMMUTABLE_CACHE_CONTROL,
      },
      customMetadata: {
        channel: env.AY_RELEASE_CHANNEL,
        requestId,
      },
    });
    ctx.waitUntil(
      Promise.resolve().then(() => {
        logInfo("release.uploaded", {
          requestId,
          key,
          size: stored.size,
          etag: stored.httpEtag,
        });
      }),
    );
    return jsonResponse(
      {
        ok: true,
        key: stored.key,
        size: stored.size,
        etag: stored.httpEtag,
      },
      requestId,
      201,
    );
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse({ error: "Method not allowed" }, requestId, 405, {
      Allow: "GET, HEAD, PUT",
    });
  }

  if (request.method === "HEAD") {
    const head = await env.AY_RELEASES.head(key);
    if (head === null) {
      return jsonResponse(
        { error: "Release artifact not found", key },
        requestId,
        404,
      );
    }
    const headers = new Headers();
    head.writeHttpMetadata(headers);
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", inferContentType(key));
    }
    headers.set("ETag", head.httpEtag);
    headers.set("Content-Length", String(head.size));
    return withIsolationHeaders(
      new Response(null, { status: 200, headers }),
      requestId,
    );
  }

  const ifNoneMatch = request.headers.get("If-None-Match");
  const object = await env.AY_RELEASES.get(key);
  if (object === null) {
    return jsonResponse(
      { error: "Release artifact not found", key },
      requestId,
      404,
    );
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", inferContentType(key));
  }
  if (!headers.has("Cache-Control")) {
    headers.set("Cache-Control", IMMUTABLE_CACHE_CONTROL);
  }
  headers.set("ETag", object.httpEtag);

  if (ifNoneMatch !== null && ifNoneMatch === object.httpEtag) {
    ctx.waitUntil(object.body.cancel());
    return withIsolationHeaders(
      new Response(null, { status: 304, headers }),
      requestId,
    );
  }

  ctx.waitUntil(
    Promise.resolve().then(() => {
      logInfo("release.served", {
        requestId,
        key,
        size: object.size,
        etag: object.httpEtag,
      });
    }),
  );

  // Stream R2 object body directly without buffering in isolate memory
  return withIsolationHeaders(
    new Response(object.body, { status: 200, headers }),
    requestId,
  );
}

async function handleAiComplete(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  requestId: string,
): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, requestId, 405, {
      Allow: "POST",
    });
  }
  const authorized = await verifyBearerSecret(request, env.AY_DEPLOY_SECRET);
  if (!authorized) {
    return jsonResponse({ error: "Unauthorized" }, requestId, 401);
  }
  const body = await readBoundedJson(request);
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  if (prompt.length === 0 || prompt.length > 4096) {
    return jsonResponse(
      { error: "prompt must be a string between 1 and 4096 characters" },
      requestId,
      400,
    );
  }
  const model = env.AY_AI_MODEL;
  const result = await env.AI.run(model, {
    messages: [
      {
        role: "system",
        content: "You are the ay-edge concise technical assistant.",
      },
      { role: "user", content: prompt },
    ],
    max_tokens: 256,
  });
  ctx.waitUntil(
    Promise.resolve().then(() => {
      logInfo("ai.completed", {
        requestId,
        model,
        promptLength: prompt.length,
      });
    }),
  );
  return jsonResponse({ ok: true, model, result }, requestId, 200);
}

async function handleBrowserMarkdown(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  requestId: string,
): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, requestId, 405, {
      Allow: "POST",
    });
  }
  const authorized = await verifyBearerSecret(request, env.AY_DEPLOY_SECRET);
  if (!authorized) {
    return jsonResponse({ error: "Unauthorized" }, requestId, 401);
  }
  const body = await readBoundedJson(request);
  const rawUrl = typeof body?.url === "string" ? body.url.trim() : "";
  const target = validatePublicHttpsUrl(rawUrl);
  if (target === null) {
    return jsonResponse(
      { error: "url must be a valid public https:// URL" },
      requestId,
      400,
    );
  }

  const upstream = await env.BROWSER.quickAction("markdown", {
    url: target.toString(),
  });
  ctx.waitUntil(
    Promise.resolve().then(() => {
      logInfo("browser.markdown", {
        requestId,
        targetHost: target.hostname,
        status: upstream.status,
      });
    }),
  );
  return withIsolationHeaders(upstream, requestId);
}

async function routeRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  requestId: string,
): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === "/health") {
    return jsonResponse(
      {
        ok: true,
        service: "ay-edge",
        env: env.AY_EDGE_ENV,
        channel: env.AY_RELEASE_CHANNEL,
        isolation: {
          coop: CROSS_ORIGIN_ISOLATION_HEADERS["Cross-Origin-Opener-Policy"],
          coep: CROSS_ORIGIN_ISOLATION_HEADERS["Cross-Origin-Embedder-Policy"],
          corp: CROSS_ORIGIN_ISOLATION_HEADERS["Cross-Origin-Resource-Policy"],
        },
        bindings: {
          releases: Boolean(env.AY_RELEASES),
          ai: Boolean(env.AI),
          browser: Boolean(env.BROWSER),
          agent: Boolean(env.AyEdgeAgent),
        },
      },
      requestId,
      200,
    );
  }

  if (pathname === "/json/version" || pathname === "/json/version/") {
    return jsonResponse(
      {
        Browser: `ay-edge/${env.AY_RELEASE_CHANNEL}`,
        "Protocol-Version": "1.3",
        Runtime: "cloudflare-workers",
        Isolation: {
          coop: CROSS_ORIGIN_ISOLATION_HEADERS["Cross-Origin-Opener-Policy"],
          coep: CROSS_ORIGIN_ISOLATION_HEADERS["Cross-Origin-Embedder-Policy"],
        },
        AgentEndpoint: `${url.origin}/agents/ay-edge-agent/default`,
      },
      requestId,
      200,
    );
  }

  if (pathname.startsWith("/agents/")) {
    const agentResponse = await routeAgentRequest(request, env);
    if (agentResponse !== null) {
      return withIsolationHeaders(agentResponse, requestId);
    }
    return jsonResponse({ error: "Agent route not found" }, requestId, 404);
  }

  if (pathname.startsWith("/releases/")) {
    const key = parseReleaseKey(pathname.slice("/releases/".length));
    if (key === null) {
      return jsonResponse(
        { error: "Invalid release artifact key" },
        requestId,
        400,
      );
    }
    return handleReleaseRequest(request, env, ctx, key, requestId);
  }

  if (pathname === "/.well-known/agent-skills/index.json") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse({ error: "Method not allowed" }, requestId, 405, {
        Allow: "GET, HEAD",
      });
    }
    return jsonResponse(PUBLIC_REGISTRY, requestId, 200, {
      "Cache-Control": REGISTRY_CACHE_CONTROL,
    });
  }

  if (pathname === "/api/registry/public") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse({ error: "Method not allowed" }, requestId, 405, {
        Allow: "GET, HEAD",
      });
    }
    return jsonResponse(
      filterPublicRegistry(url.searchParams),
      requestId,
      200,
      {
        "Cache-Control": REGISTRY_CACHE_CONTROL,
      },
    );
  }

  if (pathname === "/api/ai/complete") {
    return handleAiComplete(request, env, ctx, requestId);
  }

  if (pathname === "/api/browser/status") {
    return jsonResponse(
      {
        ok: true,
        browserBinding: Boolean(env.BROWSER),
        quickActions: [
          "screenshot",
          "pdf",
          "content",
          "scrape",
          "links",
          "snapshot",
          "markdown",
        ],
      },
      requestId,
      200,
    );
  }

  if (pathname === "/api/browser/markdown") {
    return handleBrowserMarkdown(request, env, ctx, requestId);
  }

  if (pathname === "/") {
    return jsonResponse(
      {
        service: "ay-edge",
        ui_policy: "wgpu-or-bun-only",
        endpoints: [
          "/health",
          "/json/version",
          "/.well-known/agent-skills/index.json",
          "/api/registry/public",
          "/agents/ay-edge-agent/default",
          "/releases/:key",
        ],
      },
      requestId,
      200,
    );
  }

  return jsonResponse({ error: "Not found", path: pathname }, requestId, 404);
}

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const requestId = generateRequestId();
    const startedAt = Date.now();
    const url = new URL(request.url);

    try {
      const response = await routeRequest(request, env, ctx, requestId);
      const durationMs = Date.now() - startedAt;
      ctx.waitUntil(
        Promise.resolve().then(() => {
          logInfo("http.request", {
            requestId,
            method: request.method,
            path: url.pathname,
            status: response.status,
            durationMs,
          });
        }),
      );
      return response;
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      logError("http.unhandled_error", error, {
        requestId,
        method: request.method,
        path: url.pathname,
        durationMs,
      });
      return jsonResponse(
        { error: "Internal server error", requestId },
        requestId,
        500,
      );
    }
  },
} satisfies ExportedHandler<Env>;
