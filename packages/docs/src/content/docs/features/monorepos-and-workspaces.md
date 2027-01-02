---
title: Monorepos & Workspaces
description: How Knip discovers and configures workspaces in package-based monorepos, with per-workspace options and the `--workspace` filter.
---

Workspaces are handled out-of-the-box by Knip.

Workspaces are sometimes also referred to as package-based monorepos, or as
packages in a monorepo. Knip uses the term workspace exclusively to indicate a
directory that has a `package.json`.

## Configuration

Here's example configuration with custom `entry` and `project` patterns:

```json title="knip.json"
{
  "workspaces": {
    ".": {
      "entry": "scripts/*.js",
      "project": "scripts/**/*.js"
    },
    "packages/*": {
      "entry": "{index,cli}.ts",
      "project": "**/*.ts"
    },
    "packages/cli": {
      "entry": "bin/cli.js"
    }
  }
}
```

:::tip

Run Knip without any configuration to see if and where custom `entry` and/or
`project` files are necessary per workspace.

:::

Each workspace has the same [default configuration][1].

The root workspace is named `"."` under `workspaces` (like in the example
above).

:::caution

In a project with workspaces, the `entry` and `project` options at the root
level are ignored. Use the workspace named `"."` for those (like in the example
above).

:::

## Workspaces

Knip reads workspaces from four possible locations:

1. The `workspaces` array in `package.json` (npm, Bun, Yarn, Lerna)
2. The `packages` array in `pnpm-workspace.yaml` (pnpm)
3. The `workspaces.packages` array in `package.json` (legacy)
4. The `workspaces` object in Knip configuration

The `workspaces` in Knip configuration (4) not already defined in the root
`package.json` or `pnpm-workspace.yaml` (1, 2, 3) are added to the analysis.

:::caution

A workspace must have a `package.json` file.

:::

For projects with only a root `package.json`, please see [integrated
monorepos][2].

## Additional workspaces

If a workspace is not configured as such in `package.json#workspaces` (or
`pnpm-workspace.yaml`) it can be added to the Knip configuration manually. Add
its path to the `workspaces` configuration object the same way as
`"packages/cli": {}` in the example above.

## Source mapping

See [Source Mapping][3].

## Package aliases

A workspace package referenced through a `workspace:` alias in `package.json`,
such as `"test-utils": "workspace:@org/test-utils@*"`, resolves to the aliased
workspace in the workspace that declares the alias and in the workspaces nested
in it. This includes imports of its `exports` subpaths through the alias.

## Additional options

The following options are available inside workspace configurations:

- [ignore][4]
- [ignoreBinaries][5]
- [ignoreDependencies][6]
- [ignoreIssues][7]
- [ignoreMembers][8]
- [ignoreUnresolved][9]
- [includeEntryExports][10]
- [includeExportsUsedInSignatures][11]
- [includeSubpathExports][12]

[Plugins][13] can be configured separately per workspace.

Use `--debug` for verbose output and see the workspaces Knip includes, their
configurations, enabled plugins, glob options and resolved files.

## Filter workspaces

Use the `--workspace` (or `-W`) argument to select one or more workspaces:

```sh
knip --workspace packages/my-lib
```

The filter supports multiple formats:

```sh
knip --workspace @myorg/my-lib     # Package name
knip --workspace '@myorg/*'        # Package name glob
knip --workspace packages/my-lib   # Directory path
knip --workspace './apps/*'        # Directory glob
```

Combine selectors to include or exclude workspaces:

```sh
knip --workspace @myorg/* --workspace '!@myorg/legacy'
knip --workspace './apps/*' --workspace '@shared/utils'
```

This will include the target workspace(s), but also ancestor, dependency and
dependent workspaces. For three reasons:

- Ancestor workspaces may list dependencies in `package.json` the linted
  workspace uses.
- Dependency workspaces may provide configuration and source information used by
  the linted workspace.
- Dependent workspaces may reference exports from the linted workspace.

To lint the workspace in isolation, there are two options:

- Combine the `workspace` argument with [strict production mode][14].
- Run Knip from inside the workspace directory.

[1]: ../overview/configuration.md#defaults
[2]: ./integrated-monorepos.md
[3]: ./source-mapping.md
[4]: ../reference/configuration.md#ignore
[5]: ../reference/configuration.md#ignorebinaries
[6]: ../reference/configuration.md#ignoredependencies
[7]: ../reference/configuration.md#ignoreissues
[8]: ../reference/configuration.md#ignoremembers
[9]: ../reference/configuration.md#ignoreunresolved
[10]: ../reference/configuration.md#includeentryexports
[11]: ../reference/configuration.md#includeexportsusedinsignatures
[12]: ../reference/configuration.md#includesubpathexports
[13]: ../reference/configuration.md#plugins
[14]: ./production-mode.md#strict-mode
