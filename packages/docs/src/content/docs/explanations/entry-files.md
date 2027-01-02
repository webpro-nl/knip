---
title: Entry Files
description: What entry files are and how Knip and its plugins find them automatically from defaults, `package.json`, plugins and dynamic imports.
---

Entry files are the starting point for Knip to determine what files are used in
the codebase. More entry files lead to increased coverage of the codebase. This
also leads to more dependencies to be discovered. This page explains how Knip
and its plugins discover entry files so you don't have to configure them
yourself.

## Default entry file patterns

For brevity, the [default configuration][1] on the previous page mentions only
`index.js` and `index.ts`, but the default set of file names and extensions is
actually a bit larger:

- `index`, `main` and `cli`
- `js`, `mjs`, `cjs`, `jsx`, `ts`, `mts`, `cts` and `tsx`

This means files like `main.cjs` and `src/cli.ts` are automatically added as
entry files. Here's the default configuration in full:

```json
{
  "entry": [
    "{index,cli,main}.{js,cjs,mjs,jsx,ts,cts,mts,tsx}",
    "src/{index,cli,main}.{js,cjs,mjs,jsx,ts,cts,mts,tsx}"
  ],
  "project": ["**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx}!"]
}
```

In addition to the default locations, Knip looks for `entry` files in other
places. In a monorepo, this is done for each workspace separately.

Custom `entry` and `project` values replace these defaults, they are not merged.
Entry files from the other places on this page are still added.

## Plugins

Plugins often add entry files. For instance, the Remix, Storybook and Vitest
plugins add additional entry files. See [the next page about plugins][2] for
more details.

## Scripts in package.json

The `package.json` is scanned for entry files. The `main`, `module`, `browser`,
`bin`, `types`, `typings` and `exports` fields may contain entry files. These
are added even when `entry` is customized. The targets of a key in the `imports`
field (subpath imports) are entry files only when the key is imported somewhere;
otherwise the key is reported as an unused subpath. With
[`includeSubpathExports`][3] the same applies to the `exports` field. The
`scripts` are also parsed to find entry files and dependencies. See [Script
Parser][4] for more details.

## Ignored files

Knip respects `.gitignore` files. By default, ignored files are not added as
entry files, with two exceptions: files that match a pattern in the top-level
`entry` option, and files that a plugin's `entry` option names by their literal
path, such as `generated/main.ts`. Use the [`--no-gitignore`][5] flag on the CLI
to disable this behavior.

Knip applies the rules in `.gitignore` files and `.git/info/exclude` itself. The
global excludes file is not read, and matching is case-sensitive. A tracked file
that matches a rule is ignored too. A dependency used only in ignored files is
reported as unused, unless one of those files is imported, directly or
indirectly, from an entry file.

## Configuring project files

See [configuring project files][6] for guidance on tuning `entry` and `project`
and when to use `ignore`.

## Where Knip looks for entry files

Putting it together, Knip discovers entry files from:

- Default locations such as `index.js` and `src/index.ts`
- The `main`, `bin`, `exports` and other fields in `package.json`
- Entry and config files added by enabled plugins (the config files are entry
  files too)
- Dynamic imports: `require()` and `import()`
- `require.resolve()` and `import.meta.resolve()`
- `createRequire(import.meta.url)(…)` and
  `createRequire(import.meta.url).resolve(…)`
- `new URL('./file.js', import.meta.url)`
- Paths joined to the module directory: `path.join(__dirname, 'worker.js')`,
  `path.resolve(import.meta.dirname, 'cli.ts')`
- `navigator.serviceWorker.register('/sw.js')` with the file in the public
  directory of a Next.js project, or a Vite project with a config file
- `module.register('./loader.js')` loader registration
- Scripts the [script parser][4] extracts: `package.json` scripts, CI workflow
  `run` commands, and source-code calls (tagged `$` templates,
  `node:child_process`, `execa`, `nano-spawn`)

Entry files are added to the module graph, and module resolution may pull in
further entry files recursively until none remain.

[1]: ../overview/configuration.md#defaults
[2]: ./plugins.md
[3]: ../reference/configuration.md#includesubpathexports
[4]: ../features/script-parser.md
[5]: ../reference/cli.md#--no-gitignore
[6]: ../guides/configuring-project-files.md
