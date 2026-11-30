# globster

The glob walker and gitignore engine used by [Knip][1]:

- Fast glob lib with `exclude` function (like Node.js `fs.glob`)
- Efficient: respects `.gitignore` rules during traversal
- Session-friendly: reusable directory listings for speedy re-runs

## Usage

```ts
import { createGitignore, GlobWalker } from 'globster';

const walker = new GlobWalker();
const gitignore = createGitignore(cwd);

const files = await walker.glob(['src/**/*.ts', '!**/*.test.ts'], {
  cwd,
  gitignore,
});
const isIgnored = gitignore.isIgnored(`${cwd}/dist/index.js`);
```

`cwd` must be an absolute path and `patterns` an array, or a `TypeError` is
thrown. Point queries take absolute POSIX paths. Create a walker and an engine
for each run so they see changes on disk.

## API

### `glob(patterns, options)` and `globSync(patterns, options)`

Standalone versions of `walker.glob` and `walker.globSync`, with the same
options. Each call uses a new walker, so nothing is shared between calls: reuse
a `GlobWalker` to share listings. `gitignore: true` creates the engine for
`cwd`.

### `new GlobWalker()`

`walker.globSync(patterns, options)` returns a fresh `Set<string>` of paths
matching the [picomatch][2] globs. `walker.glob(patterns, options)` resolves to
the same paths and reads the directories it has yet to list concurrently, so
their order in the set can differ between calls.

`glob` pays off when the walker has yet to list most directories, as in a single
glob over a large tree, because its reads overlap. Once directories are listed,
both methods reuse the listings and do the same matching, and `globSync` returns
paths in a stable order. Knip uses `globSync` with one walker per run: a few
early globs list most directories, and later globs reuse those listings.

Patterns are relative to `cwd` and can be absolute (or start with `../`). A
trailing slash limits a pattern to directories, so it matches only with
`onlyDirectories`.

- `cwd` sets the base directory for patterns and relative results.
- `gitignore` applies the rules from a `createGitignore` engine and prunes
  ignored directories.
- `exclude` skips entries. Like `exclude` in `fs.glob`, it is a function or a
  list of glob patterns. The function receives `(dir, name)` and returns `true`
  to skip the entry.
- `dot` enables matching names that start with a dot. Default `false`.
- `caseSensitiveMatch` set to `false` matches every path segment regardless of
  case and returns the names as they are on disk. Default `true`.
- `absolute` returns absolute paths. By default paths are relative to `cwd`.
- `onlyDirectories` returns directories with a trailing slash. By default the
  walker returns files.
- `followSymbolicLinks` enables traversal through symbolic links and skips links
  back to an ancestor. Default `true`. The walker follows a symlink that is the
  common starting directory of the patterns either way.
- Pass `inputs` as an object with three empty sets. The walker fills
  `directories` with the directories it listed, `files` with the files it read,
  and `missing` with paths whose absence affected the result. For a `.git`
  directory in `files`, only its existence counts. Paths named `.gitignore` are
  checked without following symbolic links. A failed read sets `readError`.

#### `exclude`

A leading `!` in a pattern excludes matches, and so does each pattern in an
`exclude` list. As with `exclude` in `fs.glob`:

- An exclusion that matches a directory also excludes what is below it: `!src/*`
  excludes `src/a/b.ts`.
- Exclusions are relative to `cwd`: `!**/__tests__/**` keeps
  `../pkg/__tests__/a.ts`, and `!../**/__tests__/**` excludes it.
- Without `dot`, exclusions do not match dot paths: `!**/*.yml` keeps
  `.github/ci.yml` from `.github/**/*.yml`.
- A trailing slash also excludes files: `!dist/` excludes a file named `dist`.
- An exclusion wins over a pattern that names the path: with `.git` excluded,
  `.git/hooks/*` matches nothing. To glob inside a directory, leave it out of
  the exclusions of that call.
- Patterns in an `exclude` list do not support negation.

#### `.gitignore`

`walker.hasGitignore(dir)` reports whether the cached listing contains a
`.gitignore` file. It returns `undefined` for a directory the walker has yet to
list.

### `createGitignore(cwd, options?)`

The nearest directory at or above `cwd` with a `.git` file or directory is the
repository root. The engine reads `info/exclude` (through `commondir` in linked
worktrees), then the `.gitignore` files from the root down. The last matching
rule wins. Outside a repository the engine starts at the filesystem root.

- `exclude(dir, name)` returns true to exclude an entry before applying ignore
  rules. Directory listings and point queries use the same callback.
- `hasGitignore(dir)` reports whether a directory has a `.gitignore`, for
  example from a cache. A walk passes this from its listing. When neither knows,
  the engine calls `lstat`.

A trailing slash makes an ignore rule directory-only. For example, `build/`
ignores a directory named `build` and keeps a file of the same name. The walker
knows each entry's type from its listing. When a point query omits `isDir`, the
engine checks both cases and calls `lstat` only if the answers differ. This
checks the entry without following symlinks, so a symlink to a directory gets
the file verdict, as it does in Git.

- `root` is the discovered repository root. The engine keeps `cwd` and its
  ancestors visible so a walk can start in a directory that a parent rule
  ignores. Inherited rules still apply below `cwd`.
- `dir(path, hasGitignore?)` returns an absolute directory's `path`, `parent`,
  `ignored`, `ruleFiles` and `isIgnored(name, isDir)`. The engine skips all
  entries and rule files beneath an ignored directory.
- `isIgnored(path, isDir?)` checks an absolute path against the exclusion
  callback and ignore rules, including paths inside `.git`.
- `collectInputs(inputs, dirs)` adds what the verdicts in the `dir(path)`
  handles depend on: each `.git` checked up to the repository root, `commondir`,
  `info/exclude`, rule files, and the absent `.gitignore` paths of directories
  outside `inputs.directories`. A glob with `inputs` calls it; for point
  queries, call it directly.

### Helpers and types

- `getGitRoot(dir)`: the root `createGitignore` would use for `dir`.
- `isDynamicPattern(pattern)`: whether picomatch reads `pattern` as a glob or a
  negation.
- `escapePath(path)`: escapes glob syntax in a literal path.
- The package exports `GlobOptions`, `GlobInputs`, `Gitignore`, `GitignoreDir`
  and `GlobExclude`.

## Why

Knip needs globbing while respecting `.gitignore` rules. Globster does both at
once:

- Lines in `.gitignore` are not glob patterns. A line such as `.env` matches a
  dotenv file or a virtual environment directory, at any depth. As globs that
  takes two patterns, `**/.env` and `**/.env/**`, and every path that is kept is
  tested against both.
- The rewrite loses Git's semantics, so directories Git skips are read and
  results need filtering after the walk:
  - In Git the last matching rule wins. In a glob library's `ignore` option the
    order of patterns does not matter.
  - In Git `!` re-includes, but not below an excluded directory. A line
    `!.github` turns into `!**/.github`, which applies inside every ignored
    directory too (`node_modules` included).
- There is no walk up front to find `.gitignore` files, which a glob library's
  `ignore` option needs before the first glob. The engine reads each one when
  the walker lists its directory and, like Git, none inside an excluded
  directory. _(1)_
- One listing per directory serves every glob. An external library walks the
  tree again for each call. _(2)_
- The engine has the verdict for each entry before the walker opens it. An
  external ignore library leaves finding and layering the rule files to the
  caller, or costs more per entry. _(3)_
- A glob can report what its result depends on: the directories it listed, the
  files it read and the paths it found missing. With those, a cache knows when a
  stored result is still valid, a watcher knows when to glob again, and a
  bundler plugin knows which directories and files to watch.
- Node.js 20 has no `fs.glob`, and in later versions [`fs.glob`][3] is not fast
  and accurate yet.

The alternatives that were measured are under [Comparisons][4].

## How

- One walker serves synchronous and asynchronous callers, with the same
  semantics and listings. `glob` reads the directories a walk needs in parallel,
  `globSync` one at a time. _(4)_
- The walker keeps each listing for its lifetime, one per directory even when
  symbolic links lead to it. It also keeps the filtered listing for each
  combination of Git engine and exclusion callback, so queries that share both
  reuse each entry's verdict.
- The walker enters a directory only when a pattern can still match below it.
- For short patterns such as `app/vite.config.{js,ts}`, the walker checks
  filenames in a set instead of one regular expression per pattern or one large
  alternation.
- When the walker lists a directory, the engine reads its `.gitignore` (the
  listing says whether there is one) and derives the directory's rules from its
  parent's.

## Comparisons

The following numbers correspond to the references above:

1. Before globster, Knip walked the tree for `.gitignore` files before its first
   glob. On Sanity a whole Knip run now makes 1655 directory reads, against
   11.343 read attempts before, a saving that includes the shared listings.
2. Knip runs many globs over the same directories: with tinyglobby, one Knip run
   on Astro made 13.180 directory reads of 3140 distinct directories, and now
   makes 3103 reads of 3102. Over the 1729 recorded glob calls of the first six
   workloads the walker reads 12.793 directories where tinyglobby read 37.232.
   On Sentry the walker's listings and caches held 6.5 MiB of heap after a
   replay.
3. Options considered: [ignore][5] matches the rules of one file against one
   path: finding the files of a tree and layering them stays with the caller,
   and one instance per file gives answers Git does not. Of the libraries that
   layer files, [gitignore-filter][6] matches Git as well as globster's engine
   and takes 23 to 25 times longer per entry, while [fast-ignore][7] and
   [globby][8] got 7 and 172 of 2000 generated repositories wrong.
4. With those listings shared, replaying Knip's recorded glob calls took 61% to
   79% less time with `globSync` and 71% to 83% less with `glob` than with
   tinyglobby on Node.js 26.

### How did we measure

On a 10-core Apple M1 Pro with 32 GiB RAM, macOS 27.2.1, on AC power, with
Node.js 24.22.2 and 26.13.1. The workloads are Knip runs on
DefinitelyTyped-tools (`0b11634`), npmx.dev (`ef6105e`), Astro (`39ede5f`),
Rolldown (`0a42a68`), Sentry (`1ff3e82`, also in production mode) and Sanity
(`2c45e64`).

Every glob call of those runs was recorded with its result: 2006 calls from the
first six workloads and Knip's glob tests, and 751 from Sanity. A replay sample
is a fresh Node.js process that replays the calls once to warm up, then times
one replay with new listings. Each cell is the median of ten samples, with the
implementations interleaved. Peak RSS is the median maximum resident set size of
those samples. Retained heap is the heap still in use after a replay and a
forced garbage collection, the median of three separate samples and floored at
zero. Whole Knip runs are the median of five runs after a discarded warmup, with
the largest peak RSS of the five.

### tinyglobby

[tinyglobby][9] is great and you should probably use it, for its simpler API and
being more battle-tested. Yet Knip has specific needs (support for `.gitignore`
files and caching in session mode) and the amount of pre- and postprocessing and
performance hits using tinyglobby grew too large.

#### Comparison

Apples to apples, there's no significant difference. One call on a new walker in
a fresh process, `**/*.ts` excluding `**/node_modules/**`, the median of nine
runs in milliseconds on Node.js 26:

| Repository | `glob` | `globSync` | tinyglobby `glob` | tinyglobby `globSync` |
| ---------- | -----: | ---------: | ----------------: | --------------------: |
| Astro      |   42.4 |       80.8 |              44.7 |                  81.8 |
| Rolldown   |   53.6 |      115.1 |              60.7 |                 116.1 |
| Sentry     |   43.0 |       96.3 |              43.3 |                  93.0 |
| Sanity     |   20.4 |       46.4 |              23.7 |                  46.1 |

#### Comparison in Knip

Let's compare globster against tinyglobby + `.gitignore` walk upfront + result
filtering, i.e. what matters to Knip users. Median wall time of a whole Knip run
on Node.js 26 (in seconds), for Knip 6.49.0 (with tinyglobby) and with globster,
and peak RSS in MiB as before / after:

| Workload              | Plain, before | Plain, after | Warm `--cache`, before | Warm `--cache`, after | Peak RSS, plain | Peak RSS, warm |
| --------------------- | ------------: | -----------: | ---------------------: | --------------------: | --------------: | -------------: |
| DefinitelyTyped-tools |          0.59 |         0.50 |                   0.37 |                  0.34 |   207.2 / 186.4 |  168.6 / 155.1 |
| npmx.dev              |          3.36 |         3.27 |                   0.47 |                  0.44 |   683.2 / 676.3 |  194.0 / 190.6 |
| Astro                 |          1.74 |         1.39 |                   0.69 |                  0.63 |   511.1 / 467.6 |  218.6 / 207.7 |
| Rolldown              |          1.87 |         1.40 |                   0.69 |                  0.49 |   526.8 / 551.5 |  243.6 / 225.3 |
| Sentry                |          4.87 |         4.45 |                   1.05 |                  0.99 |   927.0 / 927.8 |  488.7 / 485.1 |
| Sentry, production    |          3.82 |         3.57 |                   0.90 |                  0.85 |   741.2 / 686.6 |  425.2 / 420.8 |
| Sanity                |          4.21 |         3.30 |                   1.76 |                  1.40 |   728.6 / 697.7 |  372.8 / 368.6 |

That's up to 25% less time needed for full Knip runs, while using up to 5% less
memory. This matters, especially for larger projects.

Breaking this down to only the globby part. Median replay time in milliseconds
on Node.js 26, retained heap in MiB as `globSync` / tinyglobby, and peak RSS in
MiB as `globSync` / `glob` / tinyglobby:

| Workload              | `globSync` | `glob` | tinyglobby | Retained heap |              Peak RSS |
| --------------------- | ---------: | -----: | ---------: | ------------: | --------------------: |
| DefinitelyTyped-tools |       19.7 |   17.8 |       61.1 |     1.1 / 0.0 |   82.8 / 84.4 / 112.2 |
| npmx.dev              |       24.9 |   21.7 |      101.4 |     1.7 / 0.1 |   90.4 / 89.2 / 119.4 |
| Astro                 |      115.5 |   79.0 |      298.4 |     6.7 / 1.3 | 127.8 / 134.1 / 183.4 |
| Rolldown              |      152.2 |  100.2 |      450.9 |     7.8 / 0.6 | 131.6 / 140.4 / 201.5 |
| Sentry                |      145.9 |   84.0 |      466.5 |     6.5 / 0.8 | 132.2 / 138.9 / 198.3 |
| Sentry, production    |       76.8 |   47.7 |      240.2 |     5.5 / 0.0 | 113.1 / 119.6 / 186.5 |
| Sanity                |      109.8 |   89.8 |      523.9 |    12.8 / 0.0 | 152.5 / 154.5 / 206.5 |

Notes:

- Globster is 61% to 83% faster while using up to 39% less memory.
- Over the 1729 calls of the first six workloads globster made 12.793 directory
  reads and 4 `stat` or `lstat` calls, against 37.232 and 58 for tinyglobby, and
  over the 751 Sanity calls 1.655 and 1, against 9.886 and 12. `glob` and
  `globSync` make the same calls.
- On Sanity, tinyglobby returns 415 fewer files for 15 of the 751 calls.

To be clear, outside Knip this is comparing apples with oranges considering
tinyglobby does what it's designed to do. Yet this is a large part of why Knip
moved from tinyglobby to globster.

### Node.js `fs.glob`

As much as I want to _use the platform™️_, it seems like Node.js isn't there
yet. Globster is modeled a bit after `fs.glob` with the `cwd` and `exclude`
function options. Currently `fs.glob` lacks options such as `dot`, `absolute`
and `followSymbolicLinks`. Performance and accuracy leave room for improvement.

#### Node.js `fs.glob`, JavaScript engine (Node.js 26.13.1)

- With exclusions passed as an array, 30 of the 2,006 calls returned different
  sets on Node.js 24 and 26. They missed 2764 paths, among them 2,569 test files
  matched by Sentry's `(static|tests/js)/**/?(*.)+(spec|test).[jt]s?(x)` and 190
  hidden paths.
- Given Git's exact verdict in a string `exclude` callback, the 404 globs that
  apply `.gitignore` rules returned 2866 ignored paths and missed 2771 others:
  for some nested entries the callback receives only a base name.
- When the glob's `cwd` differs from the process's, the `Dirent` callback was
  not called for some patterns, and 3 of 9 directory reads opened directories
  that Git excludes.
- With the string `exclude` callback, Astro, Rolldown and Sentry took 963, 2526
  and 2627 ms, against 113, 150 and 141 ms for globster.

#### Node.js `fs.glob`, native engine (Node.js 27 nightly)

The official macOS arm64 build `v27.0.0-nightly20261029510d84c330`, on four
workloads. Each cell is the median wall time over five rounds followed by the
number of calls whose result matched the expected set:

| Workload | globster            | `globSync`, no exclusions | `globSync`, string `exclude` |
| -------- | ------------------- | ------------------------- | ---------------------------- |
| Sentry   | 147.3 ms, 177 / 177 | 439.0 ms, 171 / 177       | 756.3 ms, 173 / 177          |
| Rolldown | 179.5 ms, 651 / 651 | 481.5 ms, 627 / 651       | 814.1 ms, 636 / 651          |
| Astro    | 133.1 ms, 528 / 529 | 639.7 ms, 513 / 528       | 600.9 ms, 526 / 529          |
| Sanity   | 112.0 ms, 751 / 751 | 481.9 ms, 730 / 751       | 553.8 ms, 733 / 751          |

The promise-based API was slower in both modes.

### Gitignore engines

Each engine was driven the way the walker drives this one: a verdict per entry
of each listed directory, plus point queries. The reference is
`git -c core.excludesFile= -c core.ignorecase=false check-ignore --no-index`.
The entries are those of nine starting directories in Slonik (`15ff091`), Sanity
(`2c45e64`), TanStack Query (`9b528b5`), Sentry (`1ff3e82`) and Astro
(`39ede5f`). The random repositories come from gitignore-filter's own generator,
and the cases from the test suite of `ignore`. Time is the median of 15 rounds
on Node.js 26.13.1 with the listings held in memory and a new instance per
round.

| Engine                 | Errs in 76.5K entries | Errs in 2K random repos | Errs in in 205 `ignore` cases | ns per entry, Sentry / Sanity | Packages installed |
| ---------------------- | --------------------: | ----------------------: | ----------------------------: | ----------------------------: | -----------------: |
| globster               |                     0 |                       0 |                             0 |                     314 / 695 |                  2 |
| gitignore-filter 0.1.1 |                     0 |                       0 |                             7 |                  7946 / 16070 |                  2 |
| globby 16.2.4          |                     4 |                     172 |                            64 |                 15191 / 30006 |                 24 |
| fast-ignore 2.0.0      |                     0 |                       7 |                            43 |                   3944 / 6452 |                  3 |

- `ignore` 7.0.17 matches rules from one file against one path: it was right on
  all 205 of its own cases and on the 681 random repositories with a single
  `.gitignore`. Layering the files of a tree is up to the caller. One instance
  per file is wrong, because each instance checks parent directories against its
  own rules only: with `build/` at the root and `!build/` in `a/.gitignore`, the
  root instance ignores `a/build/x.js`, which Git keeps. Rebasing all rules into
  one instance is what `gitignore-filter` does.
- `gitignore-filter` matches Git as well as globster does, but is 23 to 25 times
  slower per entry, and tries to read a `.gitignore` and checks for a `.git` in
  every directory. It rebases nested rules, so a `.gitignore` in a directory
  named `#build` or `!keep` turns into a comment or a negation. It does not
  report what a verdict read.
- `globby` reads no ancestor `.gitignore` or `info/exclude` in
  `isGitIgnoredSync`, which accounts for its 4 wrong entries. Its glob drops a
  file whose name matches a directory-only rule, such as a file named `build`
  for `build/`.
- `fast-ignore` throws on a reversed range like `[z-a]`, which Git accepts, gets
  the allowlist `*`, `!src/`, `!src/**` wrong, and cannot layer files: a later
  file cannot re-include. Its time includes rebasing all rules into one set and
  an attempt to read a `.gitignore` in every directory.

The remaining differences are listed under [Differences from git][10].

### `git ls-files`

`git ls-files --others --ignored --exclude-standard --directory` lists only
untracked paths. Across eight projects, 73 tracked files match an ignore rule
(23 in Rolldown), and Git's list would treat them as not ignored, while
`git check-ignore --no-index` and globster judge by the rules alone. It also
needs a `.git` directory and the Git binary, reads the user's global excludes
file, and stops at nested repositories.

## Differences from Git

- A walk can start in a directory that a parent rule ignores. For
  repository-wide `git check-ignore` verdicts, use
  `createGitignore(getGitRoot(cwd))`.
- Matching is case-sensitive. Git follows `core.ignorecase`, which is true by
  default on macOS and Windows, so there `Dist/` also ignores `dist/`.
- `core.excludesFile` is not read, so results do not depend on the machine.
- Tracked files are judged by the rules alone, as with
  `git check-ignore --no-index`. The index is not read.
- Without a repository, `.gitignore` files apply from the filesystem root down.
  Git applies no ignore rules outside a repository.
- One engine applies its root's rules below the root, inside nested repositories
  and submodules too. Git gives a nested repository its own rules.
- Globster follows Git on all 205 cases from [ignore][5].
- Git matches `axb` against `a[!\/]b`. Globster splits that pattern at the slash
  and misses the match.

## Git and other version control systems

The ignore rules come from Git's ignore files: the `.gitignore` in each
directory and `info/exclude`. The package never runs Git and reads no Git
configuration or environment variables, so `GIT_DIR`, `GIT_WORK_TREE` and
`GIT_CEILING_DIRECTORIES` have no effect. Use `exclude` to skip entries.

Like Git, symbolic links to `.gitignore` files are not followed.

The repository root is the nearest ancestor directory with an entry named
`.git`. The entry is not validated: an empty `.git` directory counts. Without
one, the `.gitignore` files of all ancestor directories apply, including those
above the project.

A walk treats `.git` like any other directory: with `dot`, wildcards match it
unless `exclude` skips it. Directories of other version control systems, such as
`.hg`, `.svn`, `.sl` and `.jj`, are handled the same way, and their own ignore
files are not read. Jujutsu also uses `.gitignore` files, so
those apply. A Jujutsu workspace without a `.git` entry has no repository root,
and `info/exclude` in its internal Git store is not read.

[1]: https://knip.dev
[2]: https://github.com/micromatch/picomatch
[3]: #nodejs-fsglob
[4]: #comparisons
[5]: https://github.com/kaelzhang/node-ignore
[6]: https://github.com/BlairCurrey/gitignore-filter
[7]: https://github.com/fabiospampinato/fast-ignore
[8]: https://github.com/sindresorhus/globby
[9]: https://superchupu.dev/tinyglobby
[10]: #differences-from-git
