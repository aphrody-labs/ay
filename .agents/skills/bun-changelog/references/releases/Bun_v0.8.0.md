# Bun v0.8.0 (2023-08-24)
https://github.com/oven-sh/bun/releases/tag/bun-v0.8.0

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

**[Read Bun v0.8.0's release notes on Bun's blog](https://bun.sh/blog/bun-v0.8.0)**

## What's Changed
* [install] handle `bun add` of existing `peerDependencies` correctly by @alexlamsl in https://github.com/oven-sh/bun/pull/4028
* Running missing scripts exits with non-0 by @YashoSharma in https://github.com/oven-sh/bun/pull/4026
* Bind require.resolve() by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4030
* Fixes #4010 by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4031
* Fixes #4029 and fixes #4022 by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4032
* Fixes #4001 by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4034
* Fix `path.normalize` edge case. by @Hanaasagi in https://github.com/oven-sh/bun/pull/4042
* WASM test analyzer by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4043
* fix iterating headers with `set-cookie` by @dylan-conway in https://github.com/oven-sh/bun/pull/4048
* implement `bun update` by @alexlamsl in https://github.com/oven-sh/bun/pull/4046
* implement fetching data urls by @dylan-conway in https://github.com/oven-sh/bun/pull/4000
* Fix `Bun.hash` functions by @jhmaster2000 in https://github.com/oven-sh/bun/pull/4054
* Add `env` option for `node:worker_threads` by @paperdave in https://github.com/oven-sh/bun/pull/4052
* make dynamically importing bun work by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4055
* Fix `path.format` compatibility issue. by @Hanaasagi in https://github.com/oven-sh/bun/pull/4064
* Fix require("console") #3820 by @paperdave in https://github.com/oven-sh/bun/pull/4073
* Set exports to {} in user-constructed CommonJSModuleRecords by @paperdave in https://github.com/oven-sh/bun/pull/4076
* feat(bun/test): Implement "toSatisfy" & "toIncludeRepeated" (fwup) by @TiranexDev in https://github.com/oven-sh/bun/pull/3651
* worker tests by @paperdave in https://github.com/oven-sh/bun/pull/4058
* feat(bun:test) add support for test.each() and describe.each() by @jecquas in https://github.com/oven-sh/bun/pull/4047
* Fix one of the astro segfaults, also fix bun init version by @paperdave in https://github.com/oven-sh/bun/pull/4079
* update simdutf by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4078
* Fix `XLSX.read` coredump by @Hanaasagi in https://github.com/oven-sh/bun/pull/4086
* Add support for bun --revision by @YashoSharma in https://github.com/oven-sh/bun/pull/4027
* remove non-node node-fallbacks by @paperdave in https://github.com/oven-sh/bun/pull/4082
* Sync bun-polyfills branch by @jhmaster2000 in https://github.com/oven-sh/bun/pull/4081
* add util.formatWithOptions by @paperdave in https://github.com/oven-sh/bun/pull/4090
* bun test: format description of test.each by @jecquas in https://github.com/oven-sh/bun/pull/4092
* Fixes #4062 by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4106
* fs.zig: create temp files with 0o700, not 0o007 by @adtac in https://github.com/oven-sh/bun/pull/4107
* Handle thundering herd of setInterval by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4109
* Fix memory leak in Buffer.toString('base64url') by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4111
* run files without extensions by @dylan-conway in https://github.com/oven-sh/bun/pull/4113
* make `astro build` slightly faster by making fs.realpath actually async, and fix a potential crash in fs.readFile by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4117
* Support TypeScript's `export type * as Foo from 'bar'` by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4125
* `bun-wasm` fixes & improvements by @jhmaster2000 in https://github.com/oven-sh/bun/pull/4126
* Deprecate loading `node_modules.bun` by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4131
* Fix custom config path not working. by @Hanaasagi in https://github.com/oven-sh/bun/pull/4129
* Fix worker event loop ref/unref + leak by @paperdave in https://github.com/oven-sh/bun/pull/4114
* Update Stric guides by @aquapi in https://github.com/oven-sh/bun/pull/4137
* Fix `make setup` by @paperdave in https://github.com/oven-sh/bun/pull/4148
* Make builtins' source origin use a valid url by @paperdave in https://github.com/oven-sh/bun/pull/4152
* fix importing too long of strings by @paperdave in https://github.com/oven-sh/bun/pull/4155
* chore: fix method name typo by @Hanaasagi in https://github.com/oven-sh/bun/pull/4162
* Fix event loop issue with `Bun.connect` by @paperdave in https://github.com/oven-sh/bun/pull/4157
* Update docs our current status of node compatibility by @paperdave in https://github.com/oven-sh/bun/pull/4172
* Create domjit.test.ts by @dylan-conway in https://github.com/oven-sh/bun/pull/4173
* Fix prisma linux generation by @cirospaciari in https://github.com/oven-sh/bun/pull/4150
* `bun --inspect` by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4158
* Add SvelteKit guide by @colinhacks in https://github.com/oven-sh/bun/pull/4180
* Add SolidStart guide by @colinhacks in https://github.com/oven-sh/bun/pull/4182
* Fix leaking .ptr by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/4181
* correct guide's bunfig example option by @xxxhussein in https://github.com/oven-sh/bun/pull/4192
* Add Astro guide by @colinhacks in https://github.com/oven-sh/bun/pull/4110
* refactor: move HTMLRewriter to c++ bindings by @bru02 in https://github.com/oven-sh/bun/pull/4193
* Fix(node:fs): add `buffer` parameter in `fs.read` callback. by @Hanaasagi in https://github.com/oven-sh/bun/pull/4191
* Allow IncomingRequest.req to be overwritten. by @paperdave in https://github.com/oven-sh/bun/pull/4154
* Support Nitro by @paperdave in https://github.com/oven-sh/bun/pull/4098
* Add `util.inspect.custom` support to `util.inspect/Bun.inspect/console.log` by @paperdave in https://g
