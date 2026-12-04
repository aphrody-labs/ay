# Bun v1.0.3 (2023-09-22)
https://github.com/oven-sh/bun/releases/tag/bun-v1.0.3

To install Bun v1.0.3:
```bash
curl https://bun.sh/install | bash
# or you can use npm
# npm install -g bun
```

To upgrade to Bun v1.0.3:
```bash
bun upgrade
```

**[Read Bun v1.0.3's release notes on Bun's blog](https://bun.sh/blog/bun-v1.0.3)**

## What's Changed
* VSCode Extension Bunlock Syntax-Highlighting and Docs Improvements by @JeremyFunk in https://github.com/oven-sh/bun/pull/4652
* docs(runtime): fix some typo. by @zongzi531 in https://github.com/oven-sh/bun/pull/5451
* Update development.md by @sonyarianto in https://github.com/oven-sh/bun/pull/5531
* fix(corking) uncork if needed by @cirospaciari in https://github.com/oven-sh/bun/pull/5525
* fix(request) handle undefined/null/empty signal on request by @cirospaciari in https://github.com/oven-sh/bun/pull/5503
* fix(bundler): Add a space before minified require by @davidmhewitt in https://github.com/oven-sh/bun/pull/5521
* fix(node/fs.watch): Check first char before trimming event filenames by @davidmhewitt in https://github.com/oven-sh/bun/pull/5505
* webkit upgrade by @dylan-conway in https://github.com/oven-sh/bun/pull/5535
* Follow-up for workspace docs #5379 and #5229 by @bdenham in https://github.com/oven-sh/bun/pull/5555
* fix: `ArrayBufferConstructor` type signature by @52 in https://github.com/oven-sh/bun/pull/5579
* fix: `array-buffer.test-d.ts` test by @52 in https://github.com/oven-sh/bun/pull/5580
* fix: node compatibility with empty path string (stat, exist, ...) by @coratgerl in https://github.com/oven-sh/bun/pull/4693
* Make error message when importing a node: module in a browser bundle clearer by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/5603
* docs: fix typo in lockflie nav by @Vilsol in https://github.com/oven-sh/bun/pull/5576
* Docs: path aliases fix by @e253 in https://github.com/oven-sh/bun/pull/5593
* fix(fetch) handle 100 continue by @cirospaciari in https://github.com/oven-sh/bun/pull/5496
* feat(encoding): TextDecoder support undefined by @WingLim in https://github.com/oven-sh/bun/pull/5387
* fix(child_process) unref next tick so exit/close event can be fired before application exits by @cirospaciari in https://github.com/oven-sh/bun/pull/5481
* Implement VSCode tasks for bun by @JeremyFunk in https://github.com/oven-sh/bun/pull/5529
* fix(install): Return NotSupported when errno == XDEV by @pan93412 in https://github.com/oven-sh/bun/pull/5610
* Fix ZLS commit hash in the document by @shinichy in https://github.com/oven-sh/bun/pull/5510
* Added .DS_Store to gitignore-for-init by @Cilooth in https://github.com/oven-sh/bun/pull/5628
* Workaround #5604 by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/5615
* Fix a TypeError in the documentation by @LapsTimeOFF in https://github.com/oven-sh/bun/pull/5626
* Add a way to disable the GC timer by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/5656
* Remove hardcoded references to zig in Makefile by @xbjfk in https://github.com/oven-sh/bun/pull/5660
* feat(console.log): Print anonymous when class name is unknown by @JibranKalia in https://github.com/oven-sh/bun/pull/5595
* feat(test): Implement `arrayContaining` by @WingLim in https://github.com/oven-sh/bun/pull/5572
* In `bun:sqlite`, make sure we set the number tag correctly when creating the JSValue by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/5655
* fix(config): support for registry url without trailing slash by @Hanaasagi in https://github.com/oven-sh/bun/pull/5662
* fix(docs): update formatting by @rauny-brandao in https://github.com/oven-sh/bun/pull/5685
* docs: add missing options from bun init by @jumoog in https://github.com/oven-sh/bun/pull/5638
* change circles for color-blinds by @Hamcker in https://github.com/oven-sh/bun/pull/5594
* Fix HTTP listen behavior being non-compliant with node by @paperdave in https://github.com/oven-sh/bun/pull/5689
* feat(runtime): Implement `console.Console` by @paperdave in https://github.com/oven-sh/bun/pull/5448
* Implement `node_api_create_external_string_latin1`  by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/5675
* fix(runtime/node): Allow `new Buffer.alloc()` + Upgrade WebKit by @paperdave in https://github.com/oven-sh/bun/pull/5699
* fix: remove unneeded branch in toJSONWithBytes by @liz3 in https://github.com/oven-sh/bun/pull/5684
* update llvm version from 15 to 16 in makefile by @nithinkjoy-tech in https://github.com/oven-sh/bun/pull/5696
* fix: provide empty string to 0 length process environment variables by @liz3 in https://github.com/oven-sh/bun/pull/5679
* `bun run` fix missing script error on empty file by @Parzival-3141 in https://github.com/oven-sh/bun/pull/5025
* Add navigator type definition by @ruihe774 in https://github.com/oven-sh/bun/pull/5444
* Encode slashes in package names in the registry manifest request by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/5716
* Make bun install --verbose more verbose by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/5726
* Fixes #3712 by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/5730
* Align fetch() redirect behavior with spec by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/5729
* Get artifactory to work by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/5744
* docs: Update Remix guide by @brookslybrand in https://github.com/oven-sh/bun/pull/5702
* Added react installation to react.md by @jt3k in https://github.com/oven-sh/bun/pull/5620
* remind users of the latest version by @jumoog in https://github.com/oven-sh/bun/pull/5597
* docs: update `net` node documentation by @weyert in https://github.com/oven-sh/bun/pull/5562
* docs(development): typo which would lead to wrong llvm installation by @sum117 in https://github.com/oven-sh/bun/pull/5513
* Doc updates by @colinhacks in https://github.com/oven-sh/bun/pull/5759
* fix(cli): `bun pm cache rm` command not work by @WingLim in https://github.com/oven-sh/bun/pull/4571
* fix(Makefile) by @cirospaciari
