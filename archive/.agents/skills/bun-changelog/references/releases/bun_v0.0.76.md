# bun v0.0.76 (2022-04-08)
https://github.com/oven-sh/bun/releases/tag/bun-v0.0.76

To upgrade:

```bash
bun upgrade
```

## What's new

- **[Type definitions](https://github.com/Jarred-Sumner/bun/blob/main/types/bun/bun.d.ts)** for better editor integration and TypeScript LSP! There are types for the runtime APIs now in the `bun-types` npm package. A PR for [@types/bun](https://github.com/DefinitelyTyped/DefinitelyTyped/pull/59670) is waiting review (feel free to nudge them).
- `Bun.serve()` is a fast HTTP & HTTPS server that supports the [`Request`](https://developer.mozilla.org/en-US/docs/Web/API/Request) and [`Response`](https://developer.mozilla.org/en-US/docs/Web/API/Response) Web APIs. The server is a fork of [uWebSockets](https://github.com/uNetworking/uWebSockets)
- `Bun.write()` – one API for writing files, pipes, and copying files leveraging the fastest system calls available for the input & platform. It uses the [`Blob`](https://developer.mozilla.org/en-US/docs/Web/API/Blob) Web API.
- `Bun.mmap(path)` lets you read files as a live-updating `Uint8Array` via the [mmap(2)](https://man7.org/linux/man-pages/man2/mmap.2.html) syscall. Thank you @evanwashere!!
- `Bun.hash(bufferOrString)` exposes fast non-cryptographic hashing functions. Useful for things like `ETag`, not for passwords.
- `Bun.allocUnsafe(length)` creates a new Uint8Array ~3.5x faster than new Uint8Array, but it is not zero-initialized. This is similar to Node's `Buffer.allocUnsafe`, though without the memory pool currently
- Several web APIs have been added, including `URL`
- A few more examples have been added to the `examples` folder
- Bug fixes to `fs.read()` and `fs.write()` and some more tests for fs
- `Response.redirect()`, `Response.json()`, and `Response.error()` have been added
- `import.meta.url` is now a file:// url string
- `Bun.resolve` and `Bun.resolveSync` let you resolve the same as `import` does. It throws a `ResolveError` on failure (same as `import`)
- `Bun.stderr` and `Bun.stdout` now return a `Blob`
- `SharedArrayBuffer` is now enabled (thanks @evanwashere!) 
- Updated Next.js version

### New Web APIs in bun.js

Going forward, Bun will first try to rely on WebKit/Safari's implementations of Web APIs rather than writing new ones. This will improve Web API compatibility while reducing bun's scope, without compromising performance

These Web APIs are now available in bun.js and powered by Safari's implementation:

- [`URL`](https://developer.mozilla.org/en-US/docs/Web/API/URL)
- [`URLSearchParams`](https://developer.mozilla.org/en-US/docs/Web/API/URLSearchParams)
- [`ErrorEvent`](https://developer.mozilla.org/en-US/docs/Web/API/ErrorEvent)
- [`Event`](https://developer.mozilla.org/en-US/docs/Web/API/Event)
- [`EventTarget`](https://developer.mozilla.org/en-US/docs/Web/API/EventTarget)
- [`DOMException`](https://developer.mozilla.org/en-US/docs/Web/API/DOMException)
- [`Headers`](https://developer.mozilla.org/en-US/docs/Web/API/Headers) uses WebKit's implementation now instead of a custom one
- [`AbortSignal`](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal) (not wired up to fetch or fs yet, it exists but not very useful)
- [`AbortController`](https://developer.mozilla.org/en-US/docs/Web/API/AbortController)

Also added:

- [`reportError`](https://developer.mozilla.org/en-US/docs/Web/API/reportError) (does not dispatch an `"error"` event yet)

Additionally, all the builtin constructors in bun now have a `.prototype` property (this was missing before)

## `Bun.serve` - fast HTTP server

For a hello world HTTP server that writes "bun!", `Bun.serve` serves about 2.5x more requests per second than node.js on Linux:

| Requests per second | Runtime |
| ------------------- | ------- |
| ~64,000             | Node 16 |
| ~160,000            | Bun     |

<sup>Bigger is better</sup>

<details>
<summary>Code</summary>

Bun:

```ts
Bun.serve({
  fetch(req: Request) {
    return new Response(`bun!`);
  },
  port: 3000,
});
```

Node:

```ts
require("http")
  .createServer((req, res) => res.end("bun!"))
  .listen(8080);
```

<img width="499" alt="image" src="https://user-images.githubusercontent.com/709451/162389032-fc302444-9d03-46be-ba87-c12bd8ce89a0.png">

</details>

#### Usage

Two ways to start an HTTP server with bun.js:

1. `export default` an object with a `fetch` function

If the file used to start bun has a default export with a `fetch` function, it will start the http server.

```ts
// hi.js
export default {
  fetch(req) {
    return new Response("HI!");
  },
};

// bun ./hi.js
```

`fetch` receives a [`Request`](https://developer.mozilla.org/en-US/docs/Web/API/Request) object and must return either a [`Response` ](https://developer.mozilla.org/en-US/docs/Web/API/Response) or a [`Promise<Response>`](https://developer.mozilla.org/en-US/docs/Web/API/Response). In a future version, it might have an additional arguments for things like cookies.

2. `Bun.serve` starts the http server explicitly

```ts
Bun.serve({
  fetch(req) {
    return new Response("HI!");
  },
});
```
#### Error handling

For error handling, you get an `error` function.

If `development: true` and `error` is not defined or doesn't return a `Response`, you will get an exception page with a stack trace:

<img width="687" alt="image" src="https://user-images.githubusercontent.com/709451/162382958-23614e8f-239c-4ba6-be75-b76ceef8227c.png">

It will hopefully make it easier to debug issues with bun until bun gets debugger support. This error page is based on what `bun dev` does.

**If the error function returns a `Response`, it will be served instead**

```js
Bun.serve({
  fetch(req) {
    throw new Error("woops!");
  },
  error(error: Error) {
    return new Response("Uh oh!!\n" + error.toString(), { status: 500 });
  },
});
```

**If the `error` function itself throws and `development` is `false`, a generic 500 page will be shown**

Currently, there is no way to stop t
