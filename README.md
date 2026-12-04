# ay

A complete Bun without JavaScriptCore and without WebKit.

| Directory | What | Replaces |
| --- | --- | --- |
| `bun/` | Bun upstream, complete (aphrody-labs/bun fork) | |
| `engine/boa/` | Boa upstream, complete | JavaScriptCore |
| `webview/blitz/` | Blitz upstream, complete | WebKit |
| `archive/` | Previous ay crates and packages, read-only | |

Pinned revisions: `UPSTREAMS.toml`. Gates: `just check`, `just test`, `just build`.
