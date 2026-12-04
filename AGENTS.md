# ay: agent contract

ay is a complete Bun without JavaScriptCore and without WebKit, and (next) a complete Zed lightened for agents, headless use, scripting, CI and the web. Read `/home/ay/src/docs/requests.md` (epoch) first.

## Tree
- `bun/`: Bun upstream, complete and unreduced (aphrody-labs/bun fork, rev in `UPSTREAMS.toml`). Changes to Bun itself go here as patches on top of upstream; never copy Bun code elsewhere.
- `engine/boa/`: Boa upstream, complete: the JavaScript engine that replaces JavaScriptCore.
- `webview/blitz/`: Blitz upstream, complete (Stylo, Taffy, Parley, Vello): the HTML/CSS engine that replaces WebKit.
- `archive/`: the previous ay crates and packages (ay_*, aui_*, vendored egui/wgpu/naga/boa/blitz/dioxus copies). Read-only: take code from it only to move it into the tree above, never build from it.

## Rules
- Upstream directories stay complete; refresh them by re-importing the pinned rev, then re-apply the patches.
- The JSC replacement means Bun's `src/jsc` interface implemented on Boa; the WebKit replacement means Bun's WebView on Blitz. No wrapper that shells out to a real bun or a real browser.
- Gates: `just check|test|build` run each upstream workspace's own cargo gates. Long builds are expected.
- Commit explicit paths; `gitleaks protect --staged --no-banner` before each commit.
