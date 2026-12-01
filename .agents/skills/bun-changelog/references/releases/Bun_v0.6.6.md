# Bun v0.6.6 (2023-06-01)
https://github.com/oven-sh/bun/releases/tag/bun-v0.6.6

**[Read Bun v0.6.6's release notes on Bun's blog](https://bun.sh/blog/bun-v0.6.6)**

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
<a href="https://bun.sh/blog/bun-v0.6.6">

![bun test in github action logs](https://github.com/oven-sh/bun/assets/3238291/abe19f52-87c4-441e-9ba2-19b2298bfda5)

![bun test in github annotations](https://github.com/oven-sh/bun/assets/3238291/8334fe38-0f4f-4046-beda-727a9b677b37)

</a>

## What's Changed
* Support FormData & file uploads in `fetch` body by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/3123
* fix(path) fix parse behavior by @cirospaciari in https://github.com/oven-sh/bun/pull/3134
* Add macro docs by @colinhacks in https://github.com/oven-sh/bun/pull/3139
* fix base/filename internally by @cirospaciari in https://github.com/oven-sh/bun/pull/3141
* fix wrapping optional chains by @dylan-conway in https://github.com/oven-sh/bun/pull/3142
* Make uploading files with `fetch()`fast by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/3125
* Fix typo in macro docs by @mikeroelens in https://github.com/oven-sh/bun/pull/3144
* isolated version of `path.parse` compatible with nodejs by @cirospaciari in https://github.com/oven-sh/bun/pull/3143
* Remove bun-macro-relay and update docs by @colinhacks in https://github.com/oven-sh/bun/pull/3145
* Small improvements to `bun test`  by @Electroid in https://github.com/oven-sh/bun/pull/3071
* don't rewrite `module.exports` if assign target is `update` or `replace` by @dylan-conway in https://github.com/oven-sh/bun/pull/3147


**Full Changelog**: https://github.com/oven-sh/bun/compare/bun-v0.6.5...bun-v0.6.6
