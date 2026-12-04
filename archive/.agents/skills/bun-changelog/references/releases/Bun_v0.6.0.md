# Bun v0.6.0 (2023-05-16)
https://github.com/oven-sh/bun/releases/tag/bun-v0.6.0

**[Read Bun v0.6.0's release notes on Bun's blog](https://bun.sh/blog/bun-v0.6.0)**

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

<a href="https://bun.sh/blog/bun-v0.6.0">

![image](https://github.com/oven-sh/bun/assets/709451/25748cba-d842-44a5-ad11-f789cab31c7c)

</a>


## What's Changed
* Add npm benchmark by @colinhacks in https://github.com/oven-sh/bun/pull/2555
* Dylan/fix some failing tests by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/2544
* Implement `import.meta.main` by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/2556
* fix: modules to have null prototype by @privatenumber in https://github.com/oven-sh/bun/pull/2561
* fix `deepEquals` with array holes and accessors by @dylan-conway in https://github.com/oven-sh/bun/pull/2557
* In Documentation, move --watch before the script name by @Lawlzer in https://github.com/oven-sh/bun/pull/2569
* fix: build warnings by @privatenumber in https://github.com/oven-sh/bun/pull/2562
* fix(fetch.proxy) fix proxy authentication by @cirospaciari in https://github.com/oven-sh/bun/pull/2554
* Add tests for `bun test` with preload scripts by @jakeboone02 in https://github.com/oven-sh/bun/pull/2566
* Update `typecheck` by @colinhacks in https://github.com/oven-sh/bun/pull/2572
* bun-types: infer strict `Subprocess` from `Bun.spawn()` options by @paperdave in https://github.com/oven-sh/bun/pull/1501
* docs(CONTRIBUTING): reference development guide by @privatenumber in https://github.com/oven-sh/bun/pull/2576
* fix(ws): export Server by @privatenumber in https://github.com/oven-sh/bun/pull/2575
* move resolve tests to another process by @dylan-conway in https://github.com/oven-sh/bun/pull/2578
* bun-types: infer strict `Subprocess` from `Bun.spawn()` options, part 2 by @paperdave in https://github.com/oven-sh/bun/pull/2573
* Add last modify field "mtime" for FileBlob (#1431) by @zhongweiy in https://github.com/oven-sh/bun/pull/2491
* Fix `toEqual` when the second array has extra array holes by @dylan-conway in https://github.com/oven-sh/bun/pull/2580
* docs(cli/bunx): add notice by @xHyroM in https://github.com/oven-sh/bun/pull/2574
* docs: add a section on uninstalling bun by @paperdave in https://github.com/oven-sh/bun/pull/2560
* fix: export `constants` from `fs/promises` by @paperdave in https://github.com/oven-sh/bun/pull/2567
* feat(tls.Server) basic support (cert, key, rejectUnauthorized, requestCert, ca) #2412 by @cirospaciari in https://github.com/oven-sh/bun/pull/2552
* `FileBlob` -> `BunFile`, add `BunFile.lastModified` by @colinhacks in https://github.com/oven-sh/bun/pull/2581
* chore(prettier): simplify glob and enable cache by @privatenumber in https://github.com/oven-sh/bun/pull/2589
* Add TSConfig object type to TranspilerOptions interface by @jakeboone02 in https://github.com/oven-sh/bun/pull/2545
* Bun gets a new bundler by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/2312
* Rewrite Developer Docs, Improve DX for new users, moving away from Devcontainer by @paperdave in https://github.com/oven-sh/bun/pull/2588
* Fix callout tag on development docs by @paperdave in https://github.com/oven-sh/bun/pull/2595
* Update TypeScript parsing to 5.0 by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/2593
* Fixes #2594 by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/2600
* Implement TOML & JSON support in Bun's new bundler by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/2609
* Fix symbol renaming bug by @dylan-conway in https://github.com/oven-sh/bun/pull/2613
* fix(sockets) always safe deinit socket context by @cirospaciari in https://github.com/oven-sh/bun/pull/2611
* docs: remove dev container section by @privatenumber in https://github.com/oven-sh/bun/pull/2610
* Update development.md by @rmorey in https://github.com/oven-sh/bun/pull/2625
* continue refining bundler tests 1 by @paperdave in https://github.com/oven-sh/bun/pull/2623
* fix string escaping by @dylan-conway in https://github.com/oven-sh/bun/pull/2639
* fix(fs): remove `promises.readfile` by @privatenumber in https://github.com/oven-sh/bun/pull/2630
* bundler bug fixes by @dylan-conway in https://github.com/oven-sh/bun/pull/2637
* more bundler tests by @paperdave in https://github.com/oven-sh/bun/pull/2635
* fix(net) types and add more reliable tests by @cirospaciari in https://github.com/oven-sh/bun/pull/2621
* fix bundling many entry points by @dylan-conway in https://github.com/oven-sh/bun/pull/2640
* fix expectBundled precheck by @paperdave in https://github.com/oven-sh/bun/pull/2641
* import file path and fix disabled browser require by @dylan-conway in https://github.com/oven-sh/bun/pull/2642
* Upgrade WebKit by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/2643
* Fix typo in development.md by @marktani in https://github.com/oven-sh/bun/pull/2647
* fix(server) fixes UAF of uWS headers by @cirospaciari in https://github.com/oven-sh/bun/pull/2648
* fix node-net-test hang by @cirospaciari in https://github.com/oven-sh/bun/pull/2649
* fix ambiguous import by @dylan-conway in https://github.com/oven-sh/bun/pull/2654
* Docs restructuring by @colinhacks in https://github.com/oven-sh/bun/pull/2638
* use a lazyily initialized stream for `node:crypto` `createHash` by @paperdave in https://github.com/oven-sh/bun/pull/2652
* Support `@jsx`, `@jsxRuntime`, `@jsxImportSource`, and `@jsxFragment` pragmas by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/2655
* Upgrade Zig by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/2656
* [nit] minor typo in tcp.md by @Kruithne in https://github.com/oven-sh/bun/pull/2657
* Support importing `.txt` files as strings by @Jarred-Sumner in https://github.com/oven-sh/bun/pull/2660
* toBeFalsy expect counter and test scope check by @will-richards-ii in https://github.com/oven-sh/bun/pull/2661
* more work on bundle
