# Bun v0.3.0 (2022-12-07)
https://github.com/oven-sh/bun/releases/tag/bun-v0.3.0

<a href="https://bun.sh/blog/bun-v0.3.0"><strong>Read Bun v0.3.0's release notes on Bun's blog</strong></a>

<a href="https://bun.sh/blog/bun-v0.3.0"><img  height=500 src="https://camo.githubusercontent.com/a5e8eb41bfbd074f103bdf27127fdb42545807eacf3ed30e1e17f62c3d3354f5/68747470733a2f2f62756e2e73682f76302e332e302e706e67" alt="" data-canonical-src="https://bun.sh/v0.3.0.png" style="max-width: 100%;"></a>


To install:

```bash
curl -fsSL https://bun.sh/install | bash
```

To upgrade:

```bash
bun upgrade
```

There were a lot of changes! Here's the complete list:

- Fixed various memory leaks - [`a9aa3e7`](https://github.com/oven-sh/bun/commit/a9aa3e732c2ff90ae4eff9cc8e6bb9111534d959), [`1cce9da`](https://github.com/oven-sh/bun/commit/1cce9da80a51d49e423223f24f94fee6a044ab10), [`9090f06`](https://github.com/oven-sh/bun/commit/9090f06612cbff5bd389212a8d896bcd6372683f)
- Implemented [`process.release`](https://nodejs.org/api/process.html#processrelease) - [`901c4f5`](https://github.com/oven-sh/bun/commit/901c4f57aa1fd0914c5f153fe56768f23b7a6511)
- Fixed various bugs with `RegExp` - [`5398ed5`](https://github.com/oven-sh/bun/commit/5398ed52d8a0592b4511f8c0c03391dd06e770b2), [`#1537`](https://github.com/oven-sh/bun/pull/1537), [`#1528`](https://github.com/oven-sh/bun/pull/1528), [`74e87b5`](https://github.com/oven-sh/bun/commit/74e87b5a8a94a59bbfa32bba554503921c74c68c)
- Fixed an issue with [`fs.stat()`](https://nodejs.org/api/fs.html#fsstatpath-options-callback) - [`f9f169b`](https://github.com/oven-sh/bun/commit/f9f169bb9e53afb6d9d8978ffdd4939d3033a6e8)
- Prevented [`process.stdout`](https://nodejs.org/api/process.html#processstdout) and [`process.stderr`](https://nodejs.org/api/process.html#processstderr) from being closed - [`8519ff0`](https://github.com/oven-sh/bun/commit/8519ff02e6d5449484a5a4f858626303543c8a55)
- Changed behaviour of [`Blob.size`](https://developer.mozilla.org/en-US/docs/Web/API/Blob/size) to report `Infinity` for non-files - [`d5c81b7`](https://github.com/oven-sh/bun/commit/d5c81b7423d866bcf418eaacbc1ad1a14bc23c1d)
- Fixed incorrect `exitCode` from [`spawn()`](https://github.com/oven-sh/bun#bunspawn--spawn-a-process) - [`30e1fe1`](https://github.com/oven-sh/bun/commit/30e1fe1035b0e18c16401f447b446f2fc94c167b)
- Fixed incorrect transpilation of `export = value` in TypeScript - [`1cb5a73`](https://github.com/oven-sh/bun/commit/1cb5a7324343c2c7980e0d2d0aeab74ebc602689)
- Fixed [`spawn()`](https://github.com/oven-sh/bun#bunspawn--spawn-a-process) not being killed when parent process is killed - [`1f174b9`](https://github.com/oven-sh/bun/commit/1f174b9d9580ed1101c043963b17e2bd27aedf81)
- Fixed silent error when `port` was not a number - [`e5b2e3c`](https://github.com/oven-sh/bun/commit/e5b2e3c6024492a10cb2649477657a168bf9723f)
- Added a `done` callback to support async functions in `bun:test` - [`c00359a`](https://github.com/oven-sh/bun/commit/c00359a521bfcd0d1476511962cfc50763796e61)
- Fixed various issues with [`process.nextTick()`](https://nodejs.org/api/process.html#processnexttickcallback-args) - [`fd26d2e`](https://github.com/oven-sh/bun/commit/fd26d2e9fa3a98803244d2d4d7cb8c657d4efe2a), [`2eb19a9`](https://github.com/oven-sh/bun/commit/2eb19a96b11b75e65cde00d6ac1c358b30020ef6)
- Fixed `console.log(Request)` showing an empty `url` - [`cb41d77`](https://github.com/oven-sh/bun/commit/cb41d77d2aa9ae3b4d938167d86679a429bee4fe)
- Implemented [`AbortSignal.timeout()`](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout) - [`fe4f39f`](https://github.com/oven-sh/bun/commit/fe4f39fd17b8ffbb809871b9e4c6550063f15657)
- Supported wildcard `imports` in package.json - [`a3dc33c`](https://github.com/oven-sh/bun/commit/a3dc33c13350f4227c1cfb669f095d011d34ed76)
- Fixed timers keeping the process alive unnecessarily - [`f408749`](https://github.com/oven-sh/bun/commit/f408749182f49607902921c55307f2cf94eb23db)
- Fixed an issue when object spreading [`process.env`](https://nodejs.org/dist/latest/docs/api/process.html#processenv) - [`a6cadce`](https://github.com/oven-sh/bun/commit/a6cadce6f6292b685cc4160052304b5dfc8cd3ad)
- Fixed a bug where [`Response.arrayBuffer()`](https://developer.mozilla.org/en-US/docs/Web/API/Response/arrayBuffer) would return a `Uint8Array` - [`de9a2b9`](https://github.com/oven-sh/bun/commit/de9a2b9fe54cb7fd9696a3fa8edfa9c42829280d)
- Implemented `signalCode` for [`Bun.spawn()`](https://github.com/oven-sh/bun#bunspawn--spawn-a-process) - [`0617896`](https://github.com/oven-sh/bun/commit/0617896d7045e129abac8d7fd22df0e6626d92c8)
- Supported the [`Content-Range`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Range) header when serving a file - [`0617896d`](https://github.com/oven-sh/bun/commit/0617896d7045e129abac8d7fd22df0e6626d92c8)
- Supported `bin` when using `bun link` - [`0642cf3`](https://github.com/oven-sh/bun/commit/0642cf31f34759705c92daba1016edc9e460b661)
- Improved the output of [`console.log()`](https://developer.mozilla.org/en-US/docs/Web/API/Console/log) - [`c65c320`](https://github.com/oven-sh/bun/commit/c65c320b09c795cb27523ff61eb9f9d92663c8cd)
- Fixed an issue with streams prematurely closing - [`d68f44d`](https://github.com/oven-sh/bun/commit/d68f44d604f52ad9b4b9052d42d93ffb10f83af7)
- Fixed an issue when using [`console.log()`](https://developer.mozilla.org/en-US/docs/Web/API/console/log) with an emoji - [`3cb462a`](https://github.com/oven-sh/bun/commit/3cb462a3e69811dd34200d0eaaba89471e44d82a)
- Fixed an issue when connecting to `localhost` - [`d90a638`](https://github.com/oven-sh/bun/commit/d90a638101921807d6dc8fca14fc39f843552983)
- Fixed [`Request.url`](https://developer.mozilla.org/en-US/docs/Web/API/Request/url) not showing the value from the `Host` header - [`da25733`](https://github.com/oven-sh/bun/commit/da257336b0b70df8c31da647496899cf70670000)
- Fixed memory issues in [`HTMLRewriter`](https://developers.cloudflare.com/workers/runtime-apis/html-rewriter/) 
