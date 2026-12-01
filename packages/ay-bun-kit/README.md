# bun — Claude Code plugin (generated, do not edit)

Source: `agentkit/packages/bun` (`bun run --filter bun gen`), derived from oven-sh/bun@0966e99d8f3.

| Type | Names |
|---|---|
| Skills | `api`, `bundler`, `changelog`, `compiler`, `format`, `guides`, `implementing-jsc-classes-cpp`, `implementing-jsc-classes-rust`, `javascriptcore-garbage-collector`, `lint`, `migrate`, `news`, `pm`, `runtime`, `rust-system-calls`, `slowest-tests`, `sync-react-compiler`, `test`, `verify`, `writing-bundler-tests`, `writing-dev-server-tests` |
| Commands | `find-duplicate-prs`, `find-issues`, `upgrade-boringssl`, `upgrade-nodejs`, `upgrade-webkit` |
| Agents | `migrator` |
| Hook | `PreToolUse` Bash → `bin/bun-plugin hook`: denies npm/npx/yarn/pnpm/node/tsx/jest/vitest with the Bun equivalent. Opt out with `.bun-first-off` or `BUN_FIRST=0`. |
| News | `bin/bun-plugin news <stats|recent|search|show|digest>` and `bin/bun-plugin ingest` over `../news-data/bun-news.db` |
| Sync | systemd user timers from `src/timers.ts`: ingest hourly, digest daily, upstream sync + regenerate every 6h |

`bin/bun-plugin` is AOT-compiled (`compile: { aot: true, trim: true }`).
