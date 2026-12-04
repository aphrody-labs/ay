# Bun v0.0.16 (2021-09-16)
https://github.com/oven-sh/bun/releases/tag/bun-v0.0.16

* Switch to 0.0.x instead of 0.0.0-x to fix the npm install issue 

* write the version 

* Automatically rewrite TS import paths from .jsx? -> .tsx? when .jsx? is not found

  This was already partially implemented but it was returning filenames instead of absolute paths. This matches the behavior from https://github.com/microsoft/TypeScript/issues/4595.
  
