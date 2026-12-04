## Summary
- Scope & canonical owner (`src/*`, `crates/*`, `packages/*`):
- Zero JSC / Zero WebKit verified (`ay lock-audit Cargo.lock --json`):

## Verification Gates
- [ ] `bun run typecheck`
- [ ] `bun test ./test/plugins.test.ts ./test/ecosystem.test.ts ./test/bun-unified.test.ts`
- [ ] `bun run ecosystem docs-json`
- [ ] `gitleaks detect --no-git --source . --redact`
