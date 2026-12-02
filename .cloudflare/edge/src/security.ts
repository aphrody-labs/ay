const SAFE_RELEASE_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,254}$/;
const PRIVATE_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[::1\]|172\.(1[6-9]|2\d|3[01])\.)/i;

export function generateRequestId(): string {
  return crypto.randomUUID();
}

export function generateRandomTokenHex(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Constant-time string comparison using Web Crypto SHA-256 digests so
 * secret length differences cannot leak via timing.
 */
export async function timingSafeEqualStrings(
  provided: string,
  expected: string,
): Promise<boolean> {
  const encoder = new TextEncoder();
  const [providedDigest, expectedDigest] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);

  if (typeof crypto.subtle.timingSafeEqual === "function") {
    return crypto.subtle.timingSafeEqual(providedDigest, expectedDigest);
  }

  // Constant-time XOR fallback for test runtimes without SubtleCrypto.timingSafeEqual
  const a = new Uint8Array(providedDigest);
  const b = new Uint8Array(expectedDigest);
  let diff = a.byteLength ^ b.byteLength;
  for (let i = 0; i < a.byteLength; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export async function verifyBearerSecret(
  request: Request,
  expectedSecret: string | undefined,
): Promise<boolean> {
  if (!expectedSecret || expectedSecret.length === 0) {
    return false;
  }
  const authHeader = request.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authHeader.slice("Bearer ".length).trim();
  if (provided.length === 0) {
    return false;
  }
  return timingSafeEqualStrings(provided, expectedSecret);
}

/**
 * Validate and normalize an R2 object key for `/releases/<key>`.
 * Rejects path traversal, empty keys, and disallowed characters.
 */
export function parseReleaseKey(rawSegment: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawSegment);
  } catch {
    return null;
  }
  const trimmed = decoded.replace(/^\/+/, "");
  if (
    trimmed.length === 0 ||
    trimmed.includes("..") ||
    trimmed.includes("\\") ||
    trimmed.includes("\0") ||
    !SAFE_RELEASE_KEY_RE.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

export function validatePublicHttpsUrl(raw: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") {
    return null;
  }
  if (
    PRIVATE_HOST_RE.test(parsed.hostname) ||
    parsed.hostname.endsWith(".local")
  ) {
    return null;
  }
  return parsed;
}
