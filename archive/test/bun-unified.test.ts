import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import {
  generatePublicRegistry,
  queryPublicRegistry,
} from "@aphrody/aui/ecosystem";

const REPO_ROOT = resolve(import.meta.dir, "..");

describe("Public Aphrody registry", () => {
  test("public unified Aphrody registry is deterministic and covers skills, plugins, packages, and templates", () => {
    const first = generatePublicRegistry(REPO_ROOT);
    const second = generatePublicRegistry(REPO_ROOT);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first.$schema).toBe(
      "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    );
    expect(first.counts.skills).toBeGreaterThanOrEqual(70);
    expect(first.counts.dynamicPlugins).toBeGreaterThanOrEqual(5);
    expect(first.counts.packages).toBeGreaterThanOrEqual(7);
    expect(first.counts.templates).toBeGreaterThanOrEqual(5);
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
});
