# ay

A complete Bun without JavaScriptCore or WebKit, and a lightened Zed for agents, headless use, scripting, CI and the web. Layout after chromium/chromium.

| Path | What |
| --- | --- |
| `third_party/bun/src` | Bun (aphrody-labs/bun) |
| `third_party/zed/src` | Zed and gpui (aphrody-labs/zed, gpuix) |
| `third_party/boa/src` | Boa: replaces JavaScriptCore |
| `third_party/blitz/src` | Blitz: replaces WebKit |
| `archive/` | Previous ay code, read-only |

Revisions: `.gitmodules` and each `third_party/<name>/README.upstream`. Checkout: `git submodule update --init --depth 1`.
