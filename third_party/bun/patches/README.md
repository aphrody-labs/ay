# Managed Upstream Bun Patches

Base upstream reference: `oven-sh/bun` (graph snapshot `6bd9289db`).

Instead of vendoring the `oven-sh/bun` source tree, yoyo keeps a minimal, reviewable patch
stack here to apply on top of a fresh `oven-sh/bun` checkout when building a custom Bun binary.
`series` is the ordered patch list.

## Applying

From a fresh upstream checkout, with `YOYO_ROOT` pointing at this repository:

```sh
git clone --depth 1 https://github.com/oven-sh/bun.git oven-sh-bun
cd oven-sh-bun
while read -r p; do git apply "$YOYO_ROOT/patches/bun/$p"; done < "$YOYO_ROOT/patches/bun/series"
```
