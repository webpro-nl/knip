---
title: Reject new suppressions in CI
description: Fail a pull request that adds entries to the bulk suppressions file by running Knip against the base branch's copy.
---

`knip --check-suppressions` fails on issues that the [suppressions file][1] does
not list and on entries that no longer apply. However, it does not check how an
entry got into the file, because `--suppress-all` simply accepts all current
errors in scope, including new ones. This means a pull request that adds an
issue and reruns `--suppress-all` passes the check.

If you do not want to grow the suppressions file and reject such a pull request,
consider running something like this in CI:

```sh
set -e
knip --check-suppressions
test -f .knip-suppressions.json || exit 0
git restore --source=origin/main -- .knip-suppressions.json
test -f .knip-suppressions.json || exit 0
knip
```

The second `knip` run here uses the base branch's copy of the file, so an issue
that the pull request added to the file fails the run. Entries that the pull
request pruned are reported as out of date, which does not fail the run. When
the base branch has no suppressions file yet, as in the pull request that adds
it, `git restore` removes the file and the second `test -f` skips the last run.

Fetch the base branch before this step (and use its name in place of `main`).

Notes:

- The step overwrites the checked-out suppressions file.
- Knip runs twice.
- Entries are keyed by file path, so the issues of a renamed or moved file show
  up as new.
- [Production mode][2] and [strict mode][3] use their own files. Give each file
  its own CI step: the same commands with that file's name, and the mode flag on
  both `knip` runs.

[1]: ../features/bulk-suppressions.md
[2]: ../features/production-mode.md
[3]: ../features/production-mode.md#strict-mode
