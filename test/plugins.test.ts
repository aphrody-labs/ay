import { describe, expect, test } from "bun:test";
import { openAyPlugin } from "../packages/ay-plugin-sdk/src/index.ts";

describe("ay single-workspace flat cdylib plugins via bun:ffi", () => {
  test("boa plugin evaluates JS and drains promises without JSC", () => {
    const boa = openAyPlugin("boa");
    try {
      const res = boa.invokeJson<{
        ok: boolean;
        value: string;
        jobs_drained: boolean;
      }>("eval", "21 * 2");
      expect(res.ok).toBe(true);
      expect(res.value).toBe("42");
      expect(res.jobs_drained).toBe(true);
    } finally {
      boa.close();
    }
  });

  test("blitz plugin resolves layout and rasterizes RGBA pixels via Kitesurf-patched VelloCpu", () => {
    const blitz = openAyPlugin("blitz");
    try {
      const res = blitz.invokeJson<{ ok: boolean; elements: number }>(
        "parse",
        "<div style='width:200px;height:60px'>hello</div>",
      );
      expect(res.ok).toBe(true);
      expect(res.elements).toBeGreaterThan(0);

      const paint = blitz.invokeJson<{
        ok: boolean;
        width: number;
        height: number;
        non_zero_pixels: number;
        wyhash: string;
      }>(
        "paint",
        "<div style='width:96px;height:48px;background:#2563eb'>Kitesurf</div>",
      );
      expect(paint.ok).toBe(true);
      expect(paint.width).toBeGreaterThan(0);
      expect(paint.height).toBeGreaterThan(0);
      expect(paint.non_zero_pixels).toBeGreaterThan(0);
      expect(paint.wyhash.length).toBeGreaterThan(0);
    } finally {
      blitz.close();
    }
  });

  test("dioxus plugin wires real dioxus-native DioxusDocument, subsecond, rsx! SSR, and dx check", () => {
    const dx = openAyPlugin("dioxus");
    try {
      const ssr = dx.invokeJson<{ ok: boolean; html: string }>(
        "ssr",
        "Aphrody",
      );
      expect(ssr.ok).toBe(true);
      expect(ssr.html).toContain("<h1>Aphrody</h1>");

      const nativeDoc = dx.invokeJson<{
        ok: boolean;
        elements: number;
        subsecond: boolean;
      }>("native-doc", "NativeDoc");
      expect(nativeDoc.ok).toBe(true);
      expect(nativeDoc.elements).toBeGreaterThan(0);
      expect(nativeDoc.subsecond).toBe(true);

      const chk = dx.invokeJson<{ ok: boolean; roots: number }>(
        "check",
        'div { h1 { "Real" } }',
      );
      expect(chk.ok).toBe(true);
      expect(chk.roots).toBe(1);
    } finally {
      dx.close();
    }
  });

  test("gpui plugin runs real GPUI + in-tree wgpu/naga/winit + hybrid failover", () => {
    const gpui = openAyPlugin("gpui");
    try {
      const probe = gpui.invokeJson<{
        ok: boolean;
        instances_generated: number;
        wgsl_entry_points: number;
      }>("probe");
      expect(probe.ok).toBe(true);
      expect(probe.instances_generated).toBe(2);
      expect(probe.wgsl_entry_points).toBe(2);

      const wgpuInfo = gpui.invokeJson<{
        ok: boolean;
        wgpu_version: string;
        adapter_count: number;
      }>("wgpu-info");
      expect(wgpuInfo.ok).toBe(true);
      expect(wgpuInfo.wgpu_version).toContain("30.0.2");
      expect(wgpuInfo.adapter_count).toBeGreaterThanOrEqual(0);

      const naga = gpui.invokeJson<{
        ok: boolean;
        spirv_magic: string;
        spirv_words: number;
        msl_bytes: number;
        hlsl_bytes: number;
        glsl_bytes: number;
      }>("naga-compile");
      expect(naga.ok).toBe(true);
      expect(naga.spirv_magic).toBe("0x07230203");
      expect(naga.spirv_words).toBeGreaterThan(20);
      expect(naga.msl_bytes).toBeGreaterThan(100);
      expect(naga.hlsl_bytes).toBeGreaterThan(100);
      expect(naga.glsl_bytes).toBeGreaterThan(100);

      const winit = gpui.invokeJson<{
        ok: boolean;
        winit_version: string;
        physical_2x: [number, number];
      }>("winit-probe");
      expect(winit.ok).toBe(true);
      expect(winit.winit_version).toContain("0.30.13");
      expect(winit.physical_2x).toEqual([2560, 1440]);

      const hyb = gpui.invokeJson<{ ok: boolean; backend: string }>("hybrid");
      expect(hyb.ok).toBe(true);
      expect(hyb.backend.toLowerCase()).toBe("cpu");

      const wgpuShowcase = gpui.invokeJson<{
        ok: boolean;
        shaders_discovered: number;
        shaders_validated: number;
        shaders_cross_compiled_5_targets: number;
        zerocopy_magic: string;
        zerocopy_header_bytes: number;
        zerocopy_record_stride_bytes: number;
        bun_wyhash_checksum: string;
      }>("wgpu-showcase", { max_shaders: 16 });
      expect(wgpuShowcase.ok).toBe(true);
      expect(wgpuShowcase.shaders_discovered).toBeGreaterThanOrEqual(80);
      expect(wgpuShowcase.shaders_validated).toBeGreaterThanOrEqual(8);
      expect(
        wgpuShowcase.shaders_cross_compiled_5_targets,
      ).toBeGreaterThanOrEqual(8);
      expect(wgpuShowcase.zerocopy_magic).toBe("AYC1");
      expect(wgpuShowcase.zerocopy_header_bytes).toBe(40);
      expect(wgpuShowcase.zerocopy_record_stride_bytes).toBe(40);
      expect(wgpuShowcase.bun_wyhash_checksum).toMatch(/^0x[0-9a-f]{16}$/);

      const kitCat = gpui.invokeJson<{
        ok: boolean;
        zerocopy_magic: string;
        record_count: number;
        themes_count: number;
        radix_icons_count: number;
        awesome_gpui_projects: number;
        featured_best_apps_count: number;
        bun_wyhash_checksum: string;
      }>("gpui-kit-catalog");
      expect(kitCat.ok).toBe(true);
      expect(kitCat.zerocopy_magic).toBe("AYC1");
      expect(kitCat.record_count).toBeGreaterThan(0);
      expect(kitCat.themes_count).toBeGreaterThanOrEqual(20);
      expect(kitCat.radix_icons_count).toBeGreaterThanOrEqual(300);
      expect(kitCat.bun_wyhash_checksum).toMatch(/^0x[0-9a-f]{16}$/);

      const nsh = gpui.invokeJson<{
        ok: boolean;
        zerocopy_magic: string;
        zerocopy_record_stride_bytes: number;
        backend_count: number;
        taffy_layout_boxes: number;
        disassembled_nsh: { demos: number; examples: number; docs: number };
      }>("nsh-bridge", { idiom: "terminal" });
      expect(nsh.ok).toBe(true);
      expect(nsh.zerocopy_magic).toBe("NSH1");
      expect(nsh.zerocopy_record_stride_bytes).toBe(32);
      expect(nsh.backend_count).toBe(8);
      expect(nsh.taffy_layout_boxes).toBe(3);
      expect(nsh.disassembled_nsh.demos).toBeGreaterThanOrEqual(80);
      expect(nsh.disassembled_nsh.docs).toBeGreaterThanOrEqual(190);

      // Raw binary zero-copy wire format over bun:ffi (zero JSON!)
      const rawBin = gpui.invokeBytes("catalog-bin");
      expect(rawBin.byteLength).toBeGreaterThan(40);
      const magic = new TextDecoder().decode(rawBin.subarray(0, 4));
      expect(magic).toBe("AYC1");
      const view = new DataView(
        rawBin.buffer,
        rawBin.byteOffset,
        rawBin.byteLength,
      );
      const version = view.getUint16(4, true);
      const recordCount = view.getUint32(8, true);
      const checksum = view.getBigUint64(32, true);
      expect(version).toBe(1);
      expect(recordCount).toBe(kitCat.record_count);
      expect(checksum).not.toBe(0n);
    } finally {
      gpui.close();
    }
  });

  test("egui plugin tessellates real in-tree egui frame", () => {
    const egui = openAyPlugin("egui");
    try {
      const frame = egui.invokeJson<{
        ok: boolean;
        vertices: number;
        triangles: number;
      }>("frame", "Craft");
      expect(frame.ok).toBe(true);
      expect(frame.vertices).toBeGreaterThan(0);
      expect(frame.triangles).toBeGreaterThan(0);
    } finally {
      egui.close();
    }
  });

  test("aui plugin responds via ay_plugin_abi v1", () => {
    const aui = openAyPlugin("aui");
    try {
      const info = aui.invokeJson<{ ok: boolean; plugin: string }>("info");
      expect(info.ok).toBe(true);
      expect(info.plugin).toBe("aui");
    } finally {
      aui.close();
    }
  });
});
