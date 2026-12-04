# Bun patches

Patch stack for `third_party/bun/src` (the pinned revision is in `../README.upstream`). `series` lists the patches in order. Apply them from the repository root:

```sh
while read -r p; do git -C third_party/bun/src apply "$PWD/third_party/bun/patches/$p"; done < third_party/bun/patches/series
```
