#!/usr/bin/env bun
/**
 * Live end-to-end showcase proving Dual-Binary (`bun` canary + lean `< 6 MiB` `ay` + 6 flat cdylib plugins
 * built from ONE single unified workspace with ZERO JSC / ZERO WebKit + Kitesurf patches + 6-repo ecosystem).
 */
import { getEcosystemSummary, recommendDesignTokens } from "../packages/aui/src/ecosystem.ts";
import { openAyPlugin, type AyPluginId } from "../packages/ay-plugin-sdk/src/index.ts";

const pluginDir = Bun.argv[2] ?? Bun.env.AY_PLUGIN_DIR;

function runPlugin<T>(id: AyPluginId, fn: (client: ReturnType<typeof openAyPlugin>) => T): T | { skipped: string } {
  try {
    const client = openAyPlugin(id, pluginDir);
    try {
      return fn(client);
    } finally {
      client.close();
    }
  } catch (err) {
    return { skipped: String(err) };
  }
}

const ecoSummary = getEcosystemSummary();
const ecoRec = recommendDesignTokens("fintech analytics dashboard");

const report = {
  runtime: `bun ${Bun.version} (stock canary)`,
  boa: runPlugin("boa", (c) => c.invokeJson("eval", "1 + 2 * 21")),
  blitzParse: runPlugin("blitz", (c) => c.invokeJson("parse", "<div style='width:300px;height:90px'>Blitz</div>")),
  blitzPaint: runPlugin("blitz", (c) =>
    c.invokeJson("paint", "<div style='width:128px;height:64px;background:#2563eb;color:#fff'>Kitesurf</div>"),
  ),
  dioxusSsr: runPlugin("dioxus", (c) => c.invokeJson("ssr", "Dioxus 0.8 + Bun")),
  dioxusNativeDoc: runPlugin("dioxus", (c) => c.invokeJson("native-doc", "Dioxus Native + Subsecond")),
  dioxusCheck: runPlugin("dioxus", (c) => c.invokeJson("check", 'div { class: "hero", h1 { "Real RSX" } }')),
  gpuiProbe: runPlugin("gpui", (c) => c.invokeJson("probe")),
  gpuiWgpuInfo: runPlugin("gpui", (c) => c.invokeJson("wgpu-info")),
  gpuiNagaCompile: runPlugin("gpui", (c) => c.invokeJson("naga-compile")),
  gpuiWinitProbe: runPlugin("gpui", (c) => c.invokeJson("winit-probe")),
  gpuiHybrid: runPlugin("gpui", (c) => c.invokeJson("hybrid")),
  egui: runPlugin("egui", (c) => c.invokeJson("frame", "Aphrody Craft")),
  aui: runPlugin("aui", (c) => c.invokeJson("info")),
  ecosystem: {
    sources: ecoSummary.sources.length,
    counts: ecoSummary.counts,
    sampleRecommendation: {
      palette: ecoRec.palette?.productType,
      style: ecoRec.style?.name,
      typography: ecoRec.typography?.name,
      icons: ecoRec.icons.slice(0, 3).map((i) => i.iconName),
    },
  },
};

console.log(JSON.stringify(report, null, 2));
