# shell.d.ts

- `"bun".ShellExpression` type_alias
- `"bun".$` function — Runs a shell command with the [Bun Shell](https://bun.com/docs/runtime/shell).
- `"bun".$` type_alias
- `$.braces` function — Perform bash-like brace expansion on the given pattern.
- `$.escape` function — Escape strings for input into shell commands.
- `$.env` function — Change the default environment variables for shells created by this instance.
- `$.cwd` function — Change the default working directory for shells created by this instance.
- `$.nothrow` function — Configure the shell to not throw an exception on non-zero exit codes.
- `$.throws` function — Configure whether the shell should throw an exception on non-zero exit codes.
- `$.ShellPromise` class — A shell command that runs once awaited, or once an output method like
- `$.ShellError` class — An error that occurred while executing a shell command with [the Bun Shell](https://bun.com/docs/runtime/shell).
- `$.ShellOutput` interface
- `$.Shell` lexical
