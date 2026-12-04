import { dlopen, FFIType, ptr, read, suffix, toArrayBuffer } from "bun:ffi";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";

export const AY_PLUGIN_ABI_VERSION = 1;

export type AyPluginId =
  "boa" | "dioxus" | "dx" | "blitz" | "gpui" | "egui" | "aui";

const PLUGIN_STEMS: Record<AyPluginId, string> = {
  boa: "ay_boa",
  dioxus: "ay_dioxus",
  dx: "ay_dioxus",
  blitz: "ay_blitz",
  gpui: "ay_gpui",
  egui: "ay_egui",
  aui: "aui_abi",
};

export function libraryFilename(stem: string): string {
  return process.platform === "win32"
    ? `${stem}.${suffix}`
    : `lib${stem}.${suffix}`;
}

export function resolveAyPluginPath(
  id: AyPluginId,
  explicitDir?: string,
): string {
  const stem = PLUGIN_STEMS[id];
  const file = libraryFilename(stem);
  const repoRoot = resolve(import.meta.dir, "..", "..", "..");
  const candidates: string[] = [];
  if (explicitDir) candidates.push(resolve(explicitDir, file));
  if (Bun.env.AY_PLUGIN_DIR)
    candidates.push(resolve(Bun.env.AY_PLUGIN_DIR, file));
  candidates.push(resolve(homedir(), ".local", "lib", "ay", "plugins", file));
  for (const profile of ["release", "release-thin", "dist", "debug"]) {
    candidates.push(resolve(repoRoot, "target", profile, file));
  }
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  throw new Error(
    `[ay-plugin-sdk] plugin '${id}' (${file}) not found; run 'ay plugin install ${id}' or pass explicitDir.`,
  );
}

export interface AyPluginClient {
  readonly id: AyPluginId;
  readonly path: string;
  invoke(cmd: string, payload?: string | Uint8Array): string;
  invokeBytes(cmd: string, payload?: string | Uint8Array): Uint8Array;
  invokeJson<T = unknown>(cmd: string, payload?: unknown): T;
  close(): void;
}

/**
 * Open any `ay` cdylib plugin directly from stock Bun canary via `bun:ffi`.
 * Matches `AyPluginBuf { ptr: *mut u8, len: usize, cap: usize }` (24 bytes on 64-bit).
 */
export function openAyPlugin(
  id: AyPluginId,
  explicitDir?: string,
): AyPluginClient {
  const libPath = resolveAyPluginPath(id, explicitDir);
  const lib = dlopen(libPath, {
    ay_plugin_invoke: {
      args: [FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64, FFIType.ptr],
      returns: FFIType.i32,
    },
    ay_plugin_free_ptr: {
      args: [FFIType.ptr],
      returns: FFIType.void,
    },
  });

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const invokeBytes = (
    cmd: string,
    payload: string | Uint8Array = "",
  ): Uint8Array => {
    const cmdBytes = enc.encode(cmd);
    const payBytes =
      typeof payload === "string" ? enc.encode(payload) : payload;
    const outBuf = new BigUint64Array(3); // [ptr, len, cap]
    const code = lib.symbols.ay_plugin_invoke(
      ptr(cmdBytes),
      BigInt(cmdBytes.byteLength),
      payBytes.byteLength > 0 ? ptr(payBytes) : 0,
      BigInt(payBytes.byteLength),
      ptr(outBuf),
    );
    const outPtr = Number(outBuf[0]!);
    const outLen = Number(outBuf[1]!);
    let copy = new Uint8Array(0);
    if (outPtr !== 0 && outLen > 0) {
      const view = new Uint8Array(toArrayBuffer(outPtr as never, 0, outLen));
      copy = view.slice();
    }
    if (outPtr !== 0) {
      lib.symbols.ay_plugin_free_ptr(ptr(outBuf));
    }
    if (code !== 0) {
      throw new Error(
        `[ay-plugin-sdk] ${id}.${cmd} failed (code ${code}): ${dec.decode(copy)}`,
      );
    }
    return copy;
  };

  const invoke = (cmd: string, payload: string | Uint8Array = ""): string => {
    return dec.decode(invokeBytes(cmd, payload));
  };

  return {
    id,
    path: libPath,
    invoke,
    invokeBytes,
    invokeJson<T = unknown>(cmd: string, payload?: unknown): T {
      const raw =
        payload === undefined
          ? ""
          : typeof payload === "string"
            ? payload
            : JSON.stringify(payload);
      return JSON.parse(invoke(cmd, raw)) as T;
    },
    close() {
      lib.close();
    },
  };
}

export { read };
