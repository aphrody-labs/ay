# Bun v0.0.24 (2021-09-25)
https://github.com/oven-sh/bun/releases/tag/bun-v0.0.24

### Bug fixes

* Fix crash when both JSX automatic and JSX classic imports are automatically imported and unbundled 
* Fix lexing bug with the `\f` form feed character (used in Emotion & Styled Components) 
* Fix bug with resolving `"browser"` field in package.json. In some cases, it was resolving from the parent directory of the result instead of the browser scope.

### Stability
* Add integration test that checks styled-components renders successfully and no incorrect unicode characters are present in the `style` tag 

