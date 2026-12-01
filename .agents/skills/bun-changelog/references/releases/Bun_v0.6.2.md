# Bun v0.6.2 (2023-05-17)
https://github.com/oven-sh/bun/releases/tag/bun-v0.6.2

This is a couple bugfixes to the bundler & minifier and performance improvements to JavaScript thanks to JavaScriptCore team members @Constellation and @shvaikalesh

**[Read Bun v0.6.2's release notes on Bun's blog](https://bun.sh/blog/bun-v0.6.2)**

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

<a href="https://bun.sh/blog/bun-v0.6.2">

<img src="https://github.com/oven-sh/site/assets/709451/dca6b21a-ff6a-4238-803a-aead9122faa2" />

</a>

## What's Changed
* fix asset naming output paths by @dylan-conway in https://github.com/oven-sh/bun/pull/2904
* Fix segfault on passing undefined to bun.build by @paperdave in https://github.com/oven-sh/bun/pull/2902
* fix: broken link by @okisdev in https://github.com/oven-sh/bun/pull/2897
* fix template folding rope strings by @dylan-conway in https://github.com/oven-sh/bun/pull/2909
* do not fail bundles on warnings by @paperdave in https://github.com/oven-sh/bun/pull/2920
* fix: bun-plugin-server-components name by @BRKalow in https://github.com/oven-sh/bun/pull/2919

## New Contributors
* @okisdev made their first contribution in https://github.com/oven-sh/bun/pull/2897
* @BRKalow made their first contribution in https://github.com/oven-sh/bun/pull/2919

**Full Changelog**: https://github.com/oven-sh/bun/compare/bun-v0.6.1...bun-v0.6.2
