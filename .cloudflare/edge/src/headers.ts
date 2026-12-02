export const CROSS_ORIGIN_ISOLATION_HEADERS: Readonly<Record<string, string>> =
  {
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "require-corp",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  };

/**
 * Attach COOP/COEP/CORP isolation headers and X-Request-Id to an HTTP response
 * while streaming the body directly without buffering. WebSocket upgrades (101)
 * are returned untouched.
 */
export function withIsolationHeaders(
  response: Response,
  requestId: string,
): Response {
  if (response.status === 101) {
    return response;
  }
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CROSS_ORIGIN_ISOLATION_HEADERS)) {
    headers.set(key, value);
  }
  headers.set("X-Request-Id", requestId);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function jsonResponse(
  body: unknown,
  requestId: string,
  status = 200,
  extraHeaders?: HeadersInit,
): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  for (const [key, value] of Object.entries(CROSS_ORIGIN_ISOLATION_HEADERS)) {
    headers.set(key, value);
  }
  headers.set("X-Request-Id", requestId);
  return new Response(JSON.stringify(body), { status, headers });
}
