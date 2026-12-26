---
title: Troubleshooting
description: Troubleshoot Knip lint issues and exceptions using exit codes, `--debug`, and `--trace` to see where exports and dependencies are used.
---

We can distinguish two types of issues:

- [Lint issues reported by Knip][1]
- [Exceptions thrown by Knip][2]

Also see the [debug][3] and [trace][4] options below that can help to
troubleshoot issues.

:::note[Rationale]

The JavaScript/TypeScript ecosystem has a vast number of frameworks and tools.
Additionally, file locations, configuration semantics, command-line arguments
and so on vary wildly. Files and dependencies are referenced in many ways. Knip
tries harder than you think to cover it all.

Knip is intentionally strict to maximize its potential. It may initially report
many unused files. However, getting this right will result in great reports and
tidy codebases.

If it doesn't work out at first, a small change can go a long way.

:::

## Lint issues reported by Knip

Knip reports lint issues in your codebase. See [handling issues][5] to deal with
the reported issues.

If you're considering filing an issue, please read [issue reproduction][6]
first.

Exit code 1 indicates a successful run, but lint issues were found.

## Exceptions thrown by Knip

Knip may throw an exception, resulting in an unsuccessful run.

See [known issues][7] as it may be listed there and a workaround may be
available. If it isn't clear what's throwing the exception, try another run with
`--debug` to locate the cause of the issue with more details.

If you're considering filing an issue, please read [issue reproduction][6]
first.

Exit code 2 indicates an exception was thrown by Knip.

## Debug

To better understand why Knip reports what it does, run it in debug mode by
adding `--debug` to the command:

```sh
knip --debug
```

This will give a lengthy output, including:

- Included workspaces
- Used configuration per workspace
- Enabled plugins per workspace
- Glob patterns and options followed by matching file paths
- Plugin config file paths and found dependencies per plugin
- Compiled non-standard source files

## Trace

Use `--trace` to see where exports or dependencies are used:

- Use `--trace-file [path]` to output this only for the given file.
- Use `--trace-export [name]` to output this only for the given export name.
- Use `--trace-dependency [name]` to find where a dependency is imported
- Use both to trace a specific named or default export of a certain file.

This works across re-exports, barrel files and workspaces. Here's an example
screenshot:

<img src="/screenshots/trace-export.png" alt="trace export" class="mw500" />

It's like a reversed module graph. Instead of traversing imports it goes in the
opposite direction and shows where exports are imported.

The `--trace-dependency` option accepts strings for exact matches, but if it
looks like a regex that works too:

<img src="/screenshots/trace-dependency.png" alt="trace dependency" class="mw500" />

Use [`--workspace [filter]`][8] to filter accordingly.

#### Legend

| Marker | Description                         |
| ------ | :---------------------------------- |
| `✓`    | Referenced (not reported as unused) |
| `✗`    | Reported as unused                  |
| `⎆`    | Entry file                          |

Each child node is prefixed with how the export is consumed: `import`,
`importAs` (shown as `original → alias`), `importNS`, or a re-export
(`reExport`, `reExportAs`, `reExportNS`, `reExportStar`). A `refs:` line lists
the references found in that file; a `members:` line shows per-member status for
namespaces and enums. An `[ambiguous]` line lists the competing definitions when
a name reaches the file through more than one `export *`. A name that reaches
the file only through `export *` is traced from its definition. A `referencedIn`
node names a used export in the same file whose declaration refers to the traced
export, directly or through other exports. Instead of `(no imports found)`, the
tree shows `(used in file)` for an export kept by a reference in its own file
with `ignoreExportsUsedInFile`, and `(registered custom element)` for a
registered custom element.

## Opening an issue

If you want to open an issue, please see [issue reproduction][6].

## Understanding Knip

Looking to better understand how Knip works? The [entry files][9] and
[plugins][10] explanations cover two core concepts. After this you might want to
check out features like [production mode][11] and [monorepos & workspaces][12].

In a more general sense, [Why use Knip?][13] explains what Knip can do for you.

## Asking for help

If you can't find your answer in any of the aforementioned resources, feel free
to [open an issue on GitHub][14].

[1]: #lint-issues-reported-by-knip
[2]: #exceptions-thrown-by-knip
[3]: #debug
[4]: #trace
[5]: ../guides/handling-issues.mdx
[6]: ./issue-reproduction.md
[7]: ../reference/known-issues.md
[8]: ../reference/cli.md#--workspace-filter
[9]: ../explanations/entry-files.md
[10]: ../explanations/plugins.md
[11]: ../features/production-mode.md
[12]: ../features/monorepos-and-workspaces.md
[13]: ../explanations/why-use-knip.md
[14]: https://github.com/webpro-nl/knip/issues
