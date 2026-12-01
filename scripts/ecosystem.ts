#!/usr/bin/env bun
/**
 * Live CLI for querying the fused 6-repo Design / Web / SEO / Icons ecosystem + Bun skills.
 *
 * Usage:
 *   bun scripts/ecosystem.ts summary
 *   bun scripts/ecosystem.ts search <query> [--kind=palette|style|typography|ux-guideline|icon|impeccable|hallmark|web-feature|skill] [--limit=10]
 *   bun scripts/ecosystem.ts recommend <product-query>
 */
import {
  generateDocsJson,
  getEcosystemSummary,
  recommendDesignTokens,
  searchEcosystem,
  type EcosystemSearchHit,
} from "@aphrody/aui/ecosystem";

const [cmd = "summary", ...rest] = process.argv.slice(2);

if (cmd === "summary") {
  console.log(JSON.stringify(getEcosystemSummary(), null, 2));
} else if (cmd === "docs-json") {
  console.log(JSON.stringify(generateDocsJson(), null, 2));
} else if (cmd === "search") {
  let limit = 10;
  let kinds: EcosystemSearchHit["kind"][] | undefined;
  const terms: string[] = [];
  for (const arg of rest) {
    if (arg.startsWith("--limit=")) {
      limit = Math.max(1, Number(arg.slice("--limit=".length)) || 10);
    } else if (arg.startsWith("--kind=")) {
      kinds = arg.slice("--kind=".length).split(",") as EcosystemSearchHit["kind"][];
    } else {
      terms.push(arg);
    }
  }
  const query = terms.join(" ");
  const hits = searchEcosystem(query, { limit, kinds });
  console.log(JSON.stringify({ query, count: hits.length, hits }, null, 2));
} else if (cmd === "recommend") {
  const query = rest.join(" ") || "saas analytics";
  console.log(JSON.stringify(recommendDesignTokens(query), null, 2));
} else {
  console.error(`Unknown ecosystem subcommand: ${cmd}. Use: summary | search <query> | recommend <product>`);
  process.exit(2);
}
