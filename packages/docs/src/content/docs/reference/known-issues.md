---
title: Known Issues
description: Known limitations and workarounds for caching, config file errors, path aliases in config files, and the Nx daemon.
---

Known limitations and workarounds for errors during a Knip run.

See [handling issues][1] to learn more about dealing with lint issues.

## Config files

Many plugins import config files such as `webpack.config.js` and
`vite.config.ts` to find entry files and dependencies. That avoids many false
positives, but sometimes causes issues:

- [Exceptions from config files][2]
- [Unhandled rejections from config files][3]
- [Working directory in config files][4]
- [Path aliases in config files][5]
- [JSON5 syntax in config files][6]

### Exceptions from config files

Knip plugins may fail to load a JavaScript or TypeScript configuration file such
as `webpack.config.js` or `vite.config.ts`:

```sh
$ knip
ERROR: Error loading vite.config.ts
```

Knip exits with code `2` when a plugin config file fails to load.
`--no-exit-code` does not suppress this error. Without the config file, Knip may
report files and dependencies that are in use, so `--fix` does not apply any
fixes.

Knip may load such files differently, in a different environment, with missing
environment variables, missing path aliases, etcetera. Use `--debug` to locate
the cause of the issue with more details.

Potential workarounds:

- For "Cannot find module" and "ENOENT: no such file/dir, open './file'" errors:
  - Install dependencies
  - Use absolute paths, e.g. with `path.join()` or `path.resolve()`
  - [Set path aliases][5]
- Set missing environment variable(s), potential solutions:
  - Use a helper package like [dotenvx][7]
  - `KEY=VAL knip`
  - `node --env-file .env $(which knip)`
- Run the build script to generate required files.
- Disable loading the file by overriding the default `config` for that plugin.
  - Example: `vite: { config: [] }`
  - In a monorepo, be more specific like so:
    `workspaces: { "packages/lib": { vite: { config: [] } } }`
  - If this helps, add the file as an `entry` file for static analysis.
- Disable the related plugin.
  - Example: `eslint: false`
  - In a monorepo, be more specific like so:
    `workspaces: { "packages/lib": { eslint: false } }`
  - If this helps, add the file as an `entry` file for static analysis.
- As a last resort, ignore the workspace: `ignoreWorkspaces: ["packages/lib"]`.

### Unhandled rejections from config files

A configuration file may start asynchronous work that fails without a `catch` or
`await`. Knip reports the rejection, still prints its results and exits with
code `2`:

```sh
$ knip
ERROR: Unhandled rejection, likely from apps/docs/next.config.mjs (Build failed with 1 error:)
ERROR: Please fix or visit https://knip.dev/reference/known-issues
```

The named file is the one Knip was loading or whose work was still running. When
a dependency shared between config files causes the rejection, another file may
be named.

Sometimes updating the dependency that causes the rejection might help. For
example, upgrading `fumadocs-mdx` to v15.2.1 or later resolved the reported
case.

See [exceptions from config files][2] for more potential workarounds.

Note that `--no-exit-code` does not suppress this error.

### Working directory in config files

Knip loads configuration files in workspaces without changing the working
directory. In a monorepo, such a file runs from the directory Knip was started
in, typically the root, while the tool itself usually runs from the workspace
directory.

In the file and the libraries it calls, `process.cwd()` returns that directory
and relative file paths resolve from it. This may result in an error, or in a
file that loads fine but behaves differently, for example when it generates
files based on the working directory.

Potential workarounds:

- Use absolute paths based on the location of the configuration file, e.g. with
  `import.meta.dirname` (or `__dirname`).
- Disable loading the file, see [exceptions from config files][2].

### Path aliases in config files

Loading the configuration file (e.g. `cypress.config.ts`) for one of Knip's
plugins may give an error:

```sh
$ knip
Analyzing workspace ....
Error loading .../cypress.config.ts
Reason: Cannot find module '@alias/name'
Require stack:
- .../cypress.config.ts
```

Some tools (such as Cypress and Jest) support using TypeScript path aliases in
the configuration file.

Potential workarounds:

- Rewrite the import in the configuration file to a relative import.
- Inject support with a module like `tsx`: `NODE_OPTIONS="--import tsx" knip`
- Or `tsconfig-paths`: `NODE_OPTIONS="--import tsconfig-paths/register.js" knip`
- Use Bun with [knip-bun][8].
- See [exceptions from config files][2] for more potential workarounds.

### JSON5 syntax in config files

Knip parses `.json5` configuration files (e.g. `electron-builder.json5`) as JSON
with comments and trailing commas. Other JSON5 syntax gives an error:

```sh
$ knip
ERROR: Error loading electron-builder.json5 (Expected property name or '}' in JSON at position 5 (line 3 column 3))
```

Not supported include unquoted and single-quoted keys, single-quoted and
multi-line strings, and character escapes that JSON lacks (such as `\x41`),
hexadecimal numbers, a leading or trailing decimal point, a leading `+`,
`Infinity` and `NaN`, white space other than spaces, tabs and newlines.

Potential workarounds:

- Limit the file to supported syntax, e.g. use double-quoted keys and strings.
- Disable loading the file, see [exceptions from config files][2].

## Nx Daemon

In Nx projects you might encounter this error:

```sh
NX   Daemon process terminated and closed the connection
```

The solution is to [disable the Nx Daemon][9]:

```sh
NX_DAEMON=false knip
```

## Raw transfer memory errors

In a process with limited virtual memory, such as a container with `ulimit -v`,
oxc-parser raw transfer may fail:

```sh
Error: Failed to allocate raw transfer buffer
```

Disable raw transfer to use the normal parser path:

```sh
KNIP_DISABLE_RAW_TRANSFER=1 knip
```

## Ambient modules

TypeScript can resolve `import type { Settings } from 'app-config'` through
`declare module 'app-config'` in a local `.d.ts` file. Knip may report
`app-config` as an unlisted dependency.

If the module exists only in your project, point Knip's [`paths`][10] at the
file that declares it.

```json title="knip.json"
{
  "paths": {
    "app-config": ["./env.d.ts"]
  }
}
```

For a declaration that augments an installed package, keep the package in the
importing workspace's `package.json`.

## Type-only workspace dependencies

With `--strict --workspace packages/app`, Knip can report a sibling package in
the app's `dependencies` as unused when the sibling exports only declaration
files.

Include both workspaces so Knip can resolve the declaration target.

```sh
knip --strict --workspace packages/app --workspace packages/types
```

## Stale dependency reports in watch mode

After you remove the last import of a package, `--watch` can still count it as
used. This can also happen with `--strict` when you change the last runtime
import to `import type`.

Restart watch mode or run Knip once without `--watch` to refresh the report.

## Stale cache results

With `--cache`, changes to configuration, path aliases, symlinks, gitignored
files or files outside the `project` patterns may leave results stale.

Run without `--cache` for fresh results, or delete the cache directory
(`node_modules/.cache/knip` by default, configurable with `--cache-location`)
before running with `--cache` again.

[1]: ../guides/handling-issues.mdx
[2]: #exceptions-from-config-files
[3]: #unhandled-rejections-from-config-files
[4]: #working-directory-in-config-files
[5]: #path-aliases-in-config-files
[6]: #json5-syntax-in-config-files
[7]: https://dotenvx.com/
[8]: ./cli.md#knip-bun
[9]: https://nx.dev/concepts/nx-daemon#turning-it-off
[10]: ./configuration.md#paths
