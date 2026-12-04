# ay: agent contract

ay is a complete Bun without JavaScriptCore and without WebKit, and a complete Zed lightened for agents, headless use, scripting, CI and the web. Its layout follows chromium/chromium. Read the epoch `docs/requests.md` first.

## Tree
- `third_party/<name>/src`: every upstream, complete, as a shallow gitlink pinned in `.gitmodules` (the only revision list); `third_party/<name>/README.upstream` records URL, revision, license and role. Today: `bun` (aphrody-labs fork), `zed` (aphrody-labs fork, gpuix), `boa` (replaces JavaScriptCore), `blitz` (replaces WebKit).
- Own code goes in top-level directories next to `third_party/`, as in Chromium (`base/`, `content/`, `headless/`, `ui/`...), and depends on `third_party/*/src` by path. Never copy upstream code into them.
- `archive/`: the previous ay crates and packages, read-only. Code leaves it only by moving into the tree above.

## Rules
- Upstream changes are commits on our fork (bun, zed) or on a fork of the upstream, never edits inside a gitlink without a pushed commit.
- No wrapper that shells out to a real bun, a real Zed or a browser.
- Gates: `just check|test|build`. Long builds are expected.
- Commit explicit paths; `gitleaks protect --staged --no-banner` before each commit.
