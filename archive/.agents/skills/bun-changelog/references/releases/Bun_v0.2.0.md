# Bun v0.2.0 (2022-10-13)
https://github.com/oven-sh/bun/releases/tag/bun-v0.2.0

To upgrade:

```bash
bun upgrade
```

To install:

```bash
curl https://bun.sh/install | bash
```

<details>
<summary>If you have any problems upgrading</summary>

Run the install script (you can run it multiple times):

```bash
curl https://bun.sh/install | bash
```

</details>

## Introducing Bun v0.2.0

![https://user-images.githubusercontent.com/709451/195575815-96df744a-1073-4292-b24d-5ba76c20b942.png](https://user-images.githubusercontent.com/709451/195575815-96df744a-1073-4292-b24d-5ba76c20b942.png)

New:

- `bun --hot` brings hot reloading &amp; zero-downtime restarts to Bun's JavaScript runtime
- `Bun.spawn` and `Bun.spawnSync` (process spawning API)
- `Request.body` - incoming HTTP request body streaming with `ReadableStream`
- _tons_ of bug fixes & reliability improvements to `Bun.serve` (HTTP server) and `fetch()` (HTTP client)
- Rewrote `setTimeout` and `setInterval` for better performance and reliability
- 2.7x+ lower memory usage for `Bun.serve` and anything using `Response` objects
- `"imports"` in package.json (`"#foo"` imports) works now https://github.com/oven-sh/bun/commit/21770eb0f31a43b3d6127ab957e271d029d6bc1b
- `"bun:test"` gets ~300x faster when using http server, websockets, etc https://github.com/oven-sh/bun/commit/524e48a81dfc6106ffcdd07b6fd035000b03146c
- Incrementally write files with `Bun.file(path).writer()`
- 30% faster Array.prototype.indexOf for strings (thanks @Constellation)
- 37% faster Array.prototype.map (thanks @Constellation)
- 1.4x - 4x faster String.prototype.substring (thanks @Constellation)
- 2.8x faster String.prototype.replace (thanks @Constellation)
- `new Blob(["hello world"])` is now [75x faster in Bun than Node](https://twitter.com/jarredsumner/status/1573204676782489600) - https://github.com/oven-sh/bun/commit/2c1926993bc4d94f9e7bc4d171217a707efd385c

Breaking:

- `bun run` and `bun` CLI arguments parsing has been changed so that anything after `bun run <file-or-script>` or `bun <file>` is passed through verbatim. This fixes a number of bugs with CLI argument parsing in both bun as a runtime and when used as a package.json `"scripts"` runner.

```bash
# before, server.js wouldn't see the --port argument
bun run server.js --port 3000
```

- `process.version` now reports a fake Node.js version instead of Bun's version. This is for compatibility with many npm packages that check for Node.js version to enable/disable features. To get Bun's version, use `Bun.version` or `process.versions.bun`.

- `Bun.serve().hostname` should return the hostname instead of the origin. This is a breaking change because it affects how URLs may be printed if you were using this getter before. https://github.com/oven-sh/bun/commit/e15fb6b9b220510df049e782d4f2f6eb3150d069

## `bun --hot`: hot reloads on the server

`bun --hot` lets you see code changes immediately, without restarting your server. Unlike popular file watchers like nodemon, `bun --hot` preserves some of the state of your app, meaning in-flight HTTP requests don't get interrupted.

<table>
<tr>
<th width="800" align="center">
Bun v0.2.0
</th>
<th width="800" align="center">
Nodemon
</th>
</tr>
</table>

![Screen Recording 2022-10-06 at 2 36 06 AM](https://user-images.githubusercontent.com/709451/195477632-5fd8a73e-014d-4589-9ba2-e075ad9eb040.gif)

To use it with Bun's HTTP server (automatic):

`server.ts` (vanilla JavaScript works too)

```ts
// The global object is preserved across code reloads
// You can use it to store state, for now until Bun implements import.meta.hot.
const reloadCount = globalThis.reloadCount || 0;
globalThis.reloadCount = reloadCount + 1;

export default {
  fetch(req: Request) {
    return new Response(`Code reloaded ${reloadCount} times`, {
      headers: { "content-type": "text/plain" },
    });
  },
};
```

Then, run:

```bash
bun --hot server.ts
```

You can also use `bun run`:

```bash
bun run --hot server.ts
```

For more information, see `bun --hot` section in Bun's readme.

## `Bun.spawn` spawn processes in Bun

`Bun.spawn` efficiently spawns a new process in Bun.

```ts
import { spawn } from "bun";

const { stdout } = await spawn(["echo", "hello world"]);
console.log(
  await new Response(
    // stdout is a ReadableStream
    stdout
  ).text()
); // "hello world"
```

`Bun.spawn` is flexible. `stdin` can be a `Response`, `Blob`, `Request`, `ArrayBuffer`, `ArrayBufferView`, `Bun.file`, `"pipe"` or `number`.

```ts
import { spawn } from "bun";

const { stdout } = spawn({
  cmd: ["esbuild"],
  // using fetch()
  stdin: await fetch(
    "https://raw.githubusercontent.com/oven-sh/bun/main/examples/hashing.js"
  ),
});

const text = await new Response(
  // stdout is a ReadableStream here
  stdout
).text();
console.log(text.slice(0, 128), "..."); // const input = "hel...
```

`stdout` and `stderr` return `ReadableStream`s when `"pipe"` is used.

## Request.body & Response.body return a `ReadableStream`

This fixes https://github.com/oven-sh/bun/issues/530

You can read `Request` & `Response` objects bodies as a ReadableStream now

## `ReadableStream` now supports async iterators

This works now:

```ts
const body = new Response(["hello"]).body;
const chunks = [];
for await (const chunk of body) {
    chunks.push(chunk);
}
```

Previously, you had to call `getReader()` like this:
```ts
const reader = body.getReader();
const chunks = [];
while (true) {
    const { done, value } = await reader.read();
    if (done) {
        break;
    }
    chunks.push(value);
}
```

## HTTP request body streaming

`Bun.serve` now supports streaming request bodies. This is useful for large file uploads.

```ts
import { serve } from "bun";

serve({
  async fetch(req) {
    // body is a ReadableStream
    const body: ReadableStream = req.body;

    const id = `upload.${Date.now()}.txt`;
    const writer 
