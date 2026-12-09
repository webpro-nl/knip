---
title: Features
description: Table of Knip capabilities including auto-fix, cache, compilers, monorepos, plugins, reporters, production mode, trace and watch mode.
---

Overview of capabilities in support of the core feature: find many [types of
issues][1].

Also see [related tooling][2].

## Overview

| Name                         | Description or example                                                |
| :--------------------------- | :-------------------------------------------------------------------- |
| [Auto-fix][3]                | Use `--fix` to auto-fix issues                                        |
| [Bulk suppressions][4]       | Use `--suppress-all` to report only new issues                        |
| [Cache][5]                   | Use `--cache` to speed up consecutive runs                            |
| [Catalog][6]                 | Report & fix unused catalog entries                                   |
| [CommonJS][7]                | CommonJS is still widely used & supported, but conditions apply       |
| [Compilers][8]               | Support for Astro, MDX, Svelte, Vue and custom compilers              |
| Configuration hints          | Display configuration hints to keep `knip.json` tidy                  |
| [Debug][9]                   | Use `--debug` for troubleshooting                                     |
| [Filters][10]                | Exclude or focus on specific issue types                              |
| [Format][11]                 | Use `--format` with `--fix` to auto-format modified files             |
| [JSDoc tags][12]             | Tag and exclude specific exports from the report                      |
| [Memory usage][13]           | Use `--memory` for detailed memory usage insights                     |
| [Monorepos][14]              | Workspaces are first-class citizens                                   |
| [Performance][15]            | Use `--performance` for detailed timing insights                      |
| [Plugins][16]                | Over 100 plugins with custom entry paths and config parsing           |
| [Plugins: inputs][17]        | Inputs are an effective mechanism to add entries, dependencies & more |
| [Plugins: CLI arguments][18] | Tool-specific CLI argument parsing makes plugins go the extra mile    |
| [Preprocessors][19]          | Preprocess issues before being reported                               |
| [Production mode][20]        | Use `--production` to lint only production code                       |
| [Reporters][21]              | Choose from many built-in reporters or use your own                   |
| [Rules][22]                  | Exclude or focus on specific issue types                              |
| [Script parser][23]          | Shell scripts and `package.json` contain entry paths and dependencies |
| [Source mapping][24]         | Map `dist` files back to `src` files                                  |
| [Strict mode][25]            | Use `--strict` to tighten and lint only production `dependencies`     |
| [Trace][26]                  | Trace exports to find where they are used                             |
| [Watch mode][27]             | Use `--watch` for live updates of unused files and exports            |
| [Workspace][28]              | Use `--workspace` to filter workspaces in a monorepo                  |

[1]: ../reference/issue-types.md
[2]: ../reference/related-tooling.md
[3]: ../features/auto-fix.mdx
[4]: ../features/bulk-suppressions.md
[5]: ../reference/cli.md#--cache
[6]: ../features/catalogs.md
[7]: ../guides/working-with-commonjs.md
[8]: ../features/compilers.md
[9]: ../guides/troubleshooting.md#debug
[10]: ../features/rules-and-filters.md#filters
[11]: ../features/auto-fix.mdx#format
[12]: ../reference/jsdoc-tsdoc-tags.md
[13]: ../reference/cli.md#--memory
[14]: ../features/monorepos-and-workspaces.md
[15]: ../reference/cli.md#--performance
[16]: ../explanations/plugins.md
[17]: ../writing-a-plugin/inputs.md
[18]: ../writing-a-plugin/argument-parsing.md
[19]: ../features/reporters.md#preprocessors
[20]: ../features/production-mode.md
[21]: ../features/reporters.md
[22]: ../features/rules-and-filters.md#rules
[23]: ../features/script-parser.md
[24]: ../features/source-mapping.md
[25]: ../features/production-mode.md#strict-mode
[26]: ../guides/troubleshooting.md#trace
[27]: ../reference/cli.md#--watch
[28]: ../features/monorepos-and-workspaces.md#filter-workspaces
