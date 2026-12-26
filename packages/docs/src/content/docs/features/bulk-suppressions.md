---
title: Bulk Suppressions
---

Knip has a built-in suppression system to ignore reported issues. This is useful
when introducing Knip to a large, existing codebase, or when you want to
temporarily ignore specific issues.

## Generating suppressions

To suppress all currently reported issues, run:

```sh
knip --suppress-all
```

This creates a `.knip-suppressions.json` file in the project root. This file
acts as a baseline: it snapshots usage issues so you can focus on new issues, or
burn down the existing ones at your own pace.

- Only issue types whose rule is `error` are suppressed. A type set to `warn` is
  reported as usual, and its existing suppression entries are kept.
- Use existing [scope flags][1] like `--include`, `--exports` and `--workspace`
  to filter suppressions.
- Use separate `--suppressions-location` paths when runs in one mode analyze the
  same files differently because of config, export flags, tags or workspace
  selection.
- Upgrading Knip can change the findings. Review them and rerun `--suppress-all`
  in the upgrade pull request.

## Managing suppressions

Only `--suppress-all` and `--prune-suppressions` write to the suppressions file.
Each prints one status line on success and exits 0 without an issue report. To
apply fixes, run `--fix` in a separate command first. A regular `knip` run only
reads the file.

`--fix` leaves suppressed issues in place. It also keeps an export that a
suppressed re-export still names, and that export stays in the report. The
editor offers no quick fix for it.

When you fix an issue, a plain run reports its stale entry and exits 0 if
nothing else fails. `--check-suppressions` makes stale entries fail the run. Run
`knip --prune-suppressions` to remove them.

```
Suppressions file is out of date: 3 suppressions no longer apply. Rerun with `--prune-suppressions` to update it.
```

A prune only removes what the run analyzed. Under a [scope flag][1] such as
`--workspace` or `--exports`, or a `--config` that covers part of the project,
entries outside that scope are left untouched. This means a run does not discard
a suppression it does not know about. Configurations that cover separate files
can share one suppressions file.

Entries are keyed by file path. Moving or renaming a file makes its issues
appear new and its old entries stale. Edit the paths to keep annotations, or
rerun `--suppress-all`.

Entries for files that no longer exist are always pruned.

### Tackling suppressed issues

To reveal a subset of suppressed issues, combine `--no-suppressions` with one or
more [scope flags][1] like `--include`, `--exports` or `--workspace`:

```sh
knip --no-suppressions --exports
```

To apply the available export fixes and then prune the resolved entries, run
both commands.

```sh
knip --no-suppressions --exports --fix
knip --prune-suppressions
```

## CI

Run `knip --check-suppressions` in CI to fail on new issues or stale entries.
Prune stale entries locally and commit the updated file with the fixes.

```sh
knip --check-suppressions
```

To fail a pull request that ~~sneaks in~~ adds entries with `--suppress-all`,
see [Reject new suppressions in CI][2].

## Editors and agents

By default, the editor extension, language server and [MCP server][3] apply the
same suppressions file, and hand back the suppressed issues separately from the
live ones. Only the CLI writes to the suppressions file.

To see suppressed issues as diagnostics in VS Code, set
`knip.suppressions.enabled` to `false` and run `Knip: Restart`.

The [JSON reporter][4] carries the same split, in a `suppressed` array beside
`issues`, which is the easiest way to track how much is left per file, per issue
type or per workspace.

## Custom fields

Knip preserves fields it does not recognize, so you can annotate entries with a
ticket, an owner or a date and they survive `--suppress-all` and
`--prune-suppressions`. Knip attaches no meaning to them.

But a [preprocessor][5] can. This one reports an entry again once its `until`
date has passed, by moving it out of `suppressedIssues` and back into the
report, which also makes the run fail:

```js title="expire-suppressions.js"
import { readFileSync } from 'node:fs';

const today = new Date().toISOString().slice(0, 10);

export default options => {
  const { suppressions } = JSON.parse(
    readFileSync('.knip-suppressions.json', 'utf8')
  );
  for (const [file, byType] of Object.entries(suppressions)) {
    for (const [type, entries] of Object.entries(byType)) {
      for (const [symbol, meta] of Object.entries(entries)) {
        if (!meta.until || meta.until > today) continue;
        const issue = options.suppressedIssues?.[type]?.[file]?.[symbol];
        if (!issue) continue;
        options.issues[type][file] ??= {};
        options.issues[type][file][symbol] = issue;
        delete options.suppressedIssues[type][file][symbol];
        options.counters[type]++;
        options.suppressedCount--;
      }
    }
  }
  return options;
};
```

```sh
knip --preprocessor ./expire-suppressions.js
```

The same shape works for anything else you want to encode: escalate entries
older than a quarter, fail only on entries owned by your team, and so on.

## Suppressions vs. JSDoc tags

The suppressions file is intended for bulk-ignoring existing issues when
introducing Knip to a codebase. For individual cases where you want to document
_why_ something is kept, prefer JSDoc tags like `@lintignore`, `@internal` or
`@public` directly in the code:

```ts
/** @lintignore Exported but unused for reasons */
export function formatDate() {}
```

Tags live next to the code, carry context naturally, and don't rely on an
external file. See [JSDoc Tags][6] for details.

That said, additional fields in the JSON file are preserved.

## Suppressions vs. ignore patterns

Use `ignore*` items for false positives (i.e. when Knip is wrong), use
suppressions for actual issues you want to fix later.

Remember that [ignore][7] patterns are nearly always a bad idea. They might hurt
performance and hide issues that you do want to know about. [Exclude the file
from analysis][8], use a more specific `ignore*` pattern to get rid of a false
positive, or suppress a specific issue temporarily.

## Suppressions file

The `.knip-suppressions.json` file is human-readable and git-friendly. Sorted
keys and one line per item:

```json title=".knip-suppressions.json"
{
  "version": 1,
  "suppressions": {
    "packages/ui/package.json": {
      "dependencies": {
        "lodash": {}
      }
    },
    "src/old-module.ts": {
      "files": {
        "src/old-module.ts": {}
      }
    },
    "src/utils/helpers.ts": {
      "exports": {
        "formatDate": {},
        "parseQuery": { "ticket": "ABC-123" }
      }
    }
  }
}
```

The default filenames:

- `.knip-suppressions.json`
- `.knip-suppressions.production.json` (for [production mode][9])
- `.knip-suppressions.strict.json` (for [strict mode][10])

Use `--suppressions-location <path>` for a custom file path.

[1]: ../reference/cli.md#scope
[2]: ../guides/reject-new-suppressions.md
[3]: ../reference/integrations.md
[4]: ./reporters.md#json
[5]: ./reporters.md#preprocessors
[6]: ../reference/jsdoc-tsdoc-tags.md
[7]: ../reference/configuration.md#ignore
[8]: ../guides/configuring-project-files.md
[9]: ./production-mode.md
[10]: ./production-mode.md#strict-mode
