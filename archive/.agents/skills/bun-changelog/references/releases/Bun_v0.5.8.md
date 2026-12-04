# Bun v0.5.8 (2023-03-20)
https://github.com/oven-sh/bun/releases/tag/bun-v0.5.8

**[Read Bun v0.5.8's release notes on Bun's blog](https://bun.sh/blog/bun-v0.5.8)**

To install:
```bash
curl https://bun.sh/install | bash
# or you can use npm
# npm install -g bun
```

To upgrade:
```bash
bun upgrade
```

## What's Changed
* Upgrade Zig by @dylan-conway in https://github.com/oven-sh/bun/pull/2151
* prefer `bun.copy()` over `std.mem.copy()` by @alexlamsl in https://github.com/oven-sh/bun/pull/2152
* [docs] Minor syntax correction in test.md by @jakeboone02 in https://github.com/oven-sh/bun/pull/2153
* fix(zig-build): disable stack probing on x86_64 so no `compiler_rt` needed by @ThatOneBro in https://github.com/oven-sh/bun/pull/2159
* fix(body) Make Request/Reponse empty body to be null by @cirospaciari in https://github.com/oven-sh/bun/pull/2156
* Implement `os.cpus` for Darwin (OS X) by @jwhear in https://github.com/oven-sh/bun/pull/2115
* Fix #2024 by @jwhear in https://github.com/oven-sh/bun/pull/2161
* fix(dns) Fix resolve4 and resolve6 behavior by @cirospaciari in https://github.com/oven-sh/bun/pull/2144
* fix `compiler_rt` linking failure on `x86_64` by @alexlamsl in https://github.com/oven-sh/bun/pull/2163
* Fix typo in `developing.md` by @charliermarsh in https://github.com/oven-sh/bun/pull/2166
* fix(zig-build): disable stack probing when building other objs too by @ThatOneBro in https://github.com/oven-sh/bun/pull/2165
* Add missing "that" in `modules.md` by @charliermarsh in https://github.com/oven-sh/bun/pull/2167
* Docs tweaks by @colinhacks in https://github.com/oven-sh/bun/pull/2160
* Fixes by @colinhacks in https://github.com/oven-sh/bun/pull/2168
* Docs by @colinhacks in https://github.com/oven-sh/bun/pull/2170
* Update hono.md by @ThatOneBro in https://github.com/oven-sh/bun/pull/2171
* Docs: Fixes broken link in express docs by @BrettBlox in https://github.com/oven-sh/bun/pull/2173
* docs: use proper CSS property in React examples by @damianstasik in https://github.com/oven-sh/bun/pull/2177
* docs: Fix sqlite.md `.serialize` typo by @Sheraff in https://github.com/oven-sh/bun/pull/2178
* docs: consistent indentation for post install commands by @johnnyreilly in https://github.com/oven-sh/bun/pull/2175
* docs: fix typo in install.md file by @fdaciuk in https://github.com/oven-sh/bun/pull/2179
* fix: fixes typo in docs/index.md by @akash-joshi in https://github.com/oven-sh/bun/pull/2182
* docs: improved language in yaml loader example by @TommasoAmici in https://github.com/oven-sh/bun/pull/2172
* docs: Fix the link to Node.js ecosystem by @raxityo in https://github.com/oven-sh/bun/pull/2181
* Replace docs/runtime/nodejs with docs/ecosystem/nodejs by @charliermarsh in https://github.com/oven-sh/bun/pull/2185
* fix: Broken link to Node.js support status page by @DreierF in https://github.com/oven-sh/bun/pull/2183
* Fix broken link in developing.md by @rmorey in https://github.com/oven-sh/bun/pull/2188
* improve `bun pm ls` by @alexlamsl in https://github.com/oven-sh/bun/pull/2192
* Update `node:http` compatibility by @ThatOneBro in https://github.com/oven-sh/bun/pull/2184
* docs: fix `globalThis.reloadCount++;` to `globalThis.count++;` by @cunzaizhuyi in https://github.com/oven-sh/bun/pull/2198
* fix ANSI escape codes piped from `stdout` to file by @alexlamsl in https://github.com/oven-sh/bun/pull/2202
* docs(configuration): update misleading comment by @rodoabad in https://github.com/oven-sh/bun/pull/2205
* resolve duplicated dependency correctly by @alexlamsl in https://github.com/oven-sh/bun/pull/2213
* Feat/os.network interfaces by @jwhear in https://github.com/oven-sh/bun/pull/2142
* Bundler uses incorrect port when dev server is listening on non-default port #1885 by @xjmdoo in https://github.com/oven-sh/bun/pull/2191
* Update module statuses in docs by @gaurishhs in https://github.com/oven-sh/bun/pull/2219
* fix(fetch.signal) capture socket and shutdown on abort signal by @cirospaciari in https://github.com/oven-sh/bun/pull/2143
* add signal on http.Server.listen by @cirospaciari in https://github.com/oven-sh/bun/pull/2223
* use abort signal on http.ClientRequest by @cirospaciari in https://github.com/oven-sh/bun/pull/2222
* fix(bun:sqlite): fix `sqliteDb.run(' ')` throwing `not an error` by @ThatOneBro in https://github.com/oven-sh/bun/pull/2226
* Update file-io.md by @maor-benami in https://github.com/oven-sh/bun/pull/2229
* Update file-io.md by @maor-benami in https://github.com/oven-sh/bun/pull/2230
* Implement `preload` support (like `node -r ` except in a config file) by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/2231
* Update clap by @jwhear in https://github.com/oven-sh/bun/pull/2238
* Add `-D`, `--dev` flags for bun install by @jwhear in https://github.com/oven-sh/bun/pull/2240
* fix (globals.d.ts) some comments fix by @cirospaciari in https://github.com/oven-sh/bun/pull/2237
* docs(ecosystem): Update FormData added vers by @ThatOneBro in https://github.com/oven-sh/bun/pull/2236
* Force a specific libdir for c-ares by @jwhear in https://github.com/oven-sh/bun/pull/2241
* fix Bun.file.arrayBuffer() segmentation fault on empty file #2248 by @cirospaciari in https://github.com/oven-sh/bun/pull/2249
* fix deinit behavior when connection is aborted using ResponseStream and abort event behavior by @cirospaciari in https://github.com/oven-sh/bun/pull/2252
* avoids segfault after aborted onReject in Bun.serve streams by @cirospaciari in https://github.com/oven-sh/bun/pull/2256
* fix(node:http/https): fix passing `URL` objs to `http.request`(#2253) by @ThatOneBro in https://github.com/oven-sh/bun/pull/2258
* fix(node:http): match Node `http.request()` GET/HEAD w/ body by @ThatOneBro in https://github.com/oven-sh/bun/pull/2262
* fix bun server segfault with abortsignal by @cirospaciari in https://github.com/oven-sh/bun/pull/2261
* Add page descriptions by @colinhacks in https://github.com/oven-sh/bun/pull/2260
* fix(bindings): mark `JSCInitialize` by @ThatOneBro in http
