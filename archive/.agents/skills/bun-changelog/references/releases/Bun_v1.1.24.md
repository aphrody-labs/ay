# Bun v1.1.24 (2024-08-14)
https://github.com/oven-sh/bun/releases/tag/bun-v1.1.24

To install Bun v1.1.24:
```bash
curl -fsSL https://bun.sh/install | bash
# or you can use npm
# npm install -g bun
```

Windows:
```bash
powershell -c "irm bun.sh/install.ps1|iex"
```

To upgrade to Bun v1.1.24:
```bash
bun upgrade
```

Bun v1.1.24 fixes a regression introduced in v1.1.23 that caused the `net` module to throw an error after upgrading from TCP -> TLS. 

The tests that would've prevented this regression were being skipped due to a credentials issue after migrating to a new CI provider. 

To prevent this regression from recurring, we have ensured tests missing credentials in our CI will always fail.

There are no release notes for this version, please see the release notes for v1.1.23.

### **[Read Bun v1.1.23's release notes on Bun's blog](https://bun.sh/blog/bun-v1.1.23)**

