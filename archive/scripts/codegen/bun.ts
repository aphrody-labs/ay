#!/usr/bin/env bun
// Bun's configure-time Rust sources (build_options.rs, byte-class tables) for the bun_* crates ay takes from the
// aphrody-labs/bun fork: runs the fork's own configure at the rev pinned in Cargo.toml and copies its codegen into
// codegen/ (BUN_CODEGEN_DIR, .cargo/config.toml).
//   bun scripts/codegen/bun.ts      (AY_BUN_DIR: the fork's checkout, default ../bun, the epoch sibling)
import { $ } from "bun";
import { cpSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "../..");
const bunDir = resolve(root, process.env.AY_BUN_DIR ?? "../bun");
const pinned = /aphrody-labs\/bun", rev = "([0-9a-f]{40})"/.exec(
  await Bun.file(join(root, "Cargo.toml")).text(),
)?.[1];
if (!pinned) throw new Error("Cargo.toml pins no aphrody-labs/bun rev");
const head = (await $`git -C ${bunDir} rev-parse HEAD`.text()).trim();
if (head !== pinned)
  throw new Error(
    `${bunDir} is at ${head}, Cargo.toml pins ${pinned}: check out the pinned rev first`,
  );
await $`bun scripts/build.ts --profile=debug --configure-only`
  .cwd(bunDir)
  .quiet();
// The configure writes build_options.rs; the removable-features table is a later ninja step: run that generator alone.
await $`bun run src/codegen/generate-removable-features.ts ${bunDir} ${join(bunDir, "build/debug/codegen")}`
  .cwd(bunDir)
  .quiet();
mkdirSync(join(root, "codegen"), { recursive: true });
cpSync(join(bunDir, "build/debug/codegen"), join(root, "codegen"), {
  recursive: true,
});
console.log(`codegen/ from aphrody-labs/bun@${pinned.slice(0, 10)}`);
