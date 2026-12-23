---
title: Production Mode
description: Use `--production` and `--strict` with `!` entry patterns to lint only shipped code, ignoring tests, stories and config files.
---

The default mode for Knip is comprehensive and targets all project code,
including configuration files, test files, Storybook stories, and so on. Test
files usually import production files. This prevents production files or their
exports from being reported as unused, while sometimes both of them can be
deleted. Knip features a "production mode" to focus only on the code that you
ship.

## Configuration

To tell Knip what is production code, add an exclamation mark behind each
`pattern!` that represents production code:

```json title="knip.json"
{
  "entry": ["src/index.ts!", "build/script.js"],
  "project": ["src/**/*.ts!", "build/*.js"]
}
```

The default mode uses these patterns too, no need to list them again without
`!`.

Depending on file structure and enabled plugins, you might not need to modify
your configuration at all.

Run Knip with the `--production` flag:

```sh
knip --production
```

Here's what's included in production mode:

- Only `entry` and `project` patterns suffixed with `!`
- Only production `entry` file patterns exported by plugins (such as Next.js and
  Remix)
- Only the `start` script (of `package.json#scripts`)
- Ignore exports with the [`@internal` tag][1]

Files referenced only from development scripts or plugin configuration, such as
a test setup file or a custom test reporter, are excluded from the analysis. A
file that is also a production entry stays included. These references do not
count as dependency usage, so a package in `dependencies` that only test or
tooling configuration uses is reported as unused.

Unused subpaths in `package.json` are not reported, since files excluded from
the analysis, such as tests, may import them.

:::note

The production run does not replace the default run. Depending on your needs you
can run either of them or both separately. Usually both modes can share the same
configuration.

:::

To see the difference between default and production mode in great detail, use
the `--debug` flag and inspect what entry and project files are used, and the
plugins that are enabled. For instance, in production mode this shows that files
such as tests and Storybook files (stories) are excluded from the analysis.

In case files like mocks and test helpers are reported as unused files, use
negated patterns to exclude those files in production mode:

```json title="knip.json"
{
  "entry": ["src/index.ts!"],
  "project": ["src/**/*.ts!", "!src/test-helpers/**!"]
}
```

Also see [configuring project files][2] to align `entry` and `project` with
production mode.

## Strict Mode

Production mode checks `dependencies` for unused packages. It also checks
`devDependencies` when looking for unlisted packages.

With `--strict`, Knip checks each workspace against its own `package.json` and
reports unused required `peerDependencies`.

Packages needed at runtime or by your [published declarations][3] belong in
`dependencies` or required `peerDependencies`. For types used only in source,
`devDependencies` is enough.

```sh
knip --production --strict
```

Using `--strict` implies `--production`, so the latter can be omitted.

## Types

Add `--exclude types` if you don't want to include types in the report:

```sh
knip --production --exclude types
```

[1]: ../reference/jsdoc-tsdoc-tags.md#internal
[2]: ../guides/configuring-project-files.md
[3]: ../guides/handling-issues.mdx#production-types
