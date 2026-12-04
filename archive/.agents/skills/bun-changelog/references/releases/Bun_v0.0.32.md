# Bun v0.0.32 (2021-10-05)
https://github.com/oven-sh/bun/releases/tag/bun-v0.0.32

# Bug fixes

- [Linux] Fix Bun failing to start when the system-installed version of ICU didn't match the dynamically linked version. The fix here is to statically link ICU. This unfortunately doubles the binary size of Bun on Linux
- Fix running `bun bun` on a networked filesystem. This is particularly relevant to WSL. The normal posix C function for moving files doesn't work if the source file is on a different mounted filesystem than the target. This fix detects the error and attempts to use sendfile() so that it copies the file faster than it would by reading the memory manually.﻿

