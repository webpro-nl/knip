# globster

The glob walker and gitignore engine used by [Knip][1]:

- Fast glob lib with `exclude` (like Node.js `fs.glob`)
- Efficient: applies `.gitignore` rules correctly during traversal
- Session-friendly: one walker shares its directory listings across globs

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

- `patterns` must be an array (or a `TypeError` is thrown)
- `cwd` must be an absolute path
- the return value is a `Set<string>`

Point queries take absolute POSIX paths. Create a walker and an ignore engine
for each run so they see changes on disk.

## API

### `glob(patterns, options)` and `globSync(patterns, options)`

Standalone versions of `walker.glob` and `walker.globSync`, with the same
options.

```ts
import { glob } from 'globster';

const files = await glob(['src/**/*.ts', '!**/*.test.ts'], { cwd });
```

This respects `.gitignore` files by default, add `gitignore: false` to override.

### `new GlobWalker()`

```ts
const walker = new GlobWalker();
const files = walker.globSync(patterns, options);
```

`walker.globSync` returns a fresh `Set<string>` of paths matching the
[picomatch][2] globs.

The async `walker.glob(patterns, options)` resolves to the same paths and reads
the directories it has yet to list concurrently, so their order in the set can
differ between calls.

When to use sync or async? `glob` pays off when the walker has yet to list most
directories, as in a single glob over a large tree, because its reads overlap.
Once directories are listed, both methods reuse the listings and do the same
matching. `globSync` returns paths in a stable order. For single invocations,
async `glob` is [the faster option][3].

For the record, Knip uses `globSync` with one walker per run: a few early globs
list most directories, and later globs reuse those listings.

Patterns are relative to `cwd` and can be absolute (or start with `../`). A
trailing slash limits a pattern to directories, so it matches only with
`onlyDirectories`.

- `cwd` sets the base directory for patterns and relative results.
- `gitignore` applies the rules from a `createGitignore` engine and prunes
  ignored directories. [↓][4]
- `exclude` skips entries. Like `exclude` in `fs.glob`, it's a function or a
  list of glob patterns. The function receives `(dir, name)` and returns `true`
  to skip the entry. [↓][5]
- `dot` enables matching names that start with a dot. Default `false`.
- `caseSensitiveMatch` set to `false` matches every path segment regardless of
  case and returns the names as they are on disk. Default `true`.
- `absolute` returns absolute paths. By default paths are relative to `cwd`.
- `onlyDirectories` returns directories with a trailing slash. By default the
  walker returns files.
- `followSymbolicLinks` enables traversal through symbolic links and skips links
  back to an ancestor. Default `true`. When `false`, symbolic links are left
  out: links to files are not returned and linked directories are not entered,
  except a link that is the common starting directory of the patterns.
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
  rules. Directory listings and point queries use the same callback. It has to
  be a function: the engine takes no pattern list.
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

### `fs`

`new GlobWalker({ fs })`, `createGitignore(cwd, { fs })` and
`getGitRoot(dir, { fs })` read through `fs` instead of `node:fs`, for example
from an in-memory file system. The standalone `glob` and `globSync` take `fs` as
an option. Give a walker and the engines it globs with the same `fs`.

```ts
const walker = new GlobWalker({ fs });
const gitignore = createGitignore(cwd, { fs });
const files = await walker.glob(['src/**/*.ts'], { cwd, gitignore });
```

`fs` implements six `node:fs` methods, typed as `FileSystemAdapter`:

- `readdir(path, { withFileTypes: true }, callback)` and
  `readdirSync(path, { withFileTypes: true })` return entries with `name`,
  `isFile()`, `isDirectory()` and `isSymbolicLink()`. `readdir` calls back
  asynchronously and reports a failure through its callback.
- `statSync(path, { throwIfNoEntry: false })` and
  `lstatSync(path, { throwIfNoEntry: false })` return an object with `isFile()`
  and `isDirectory()`, or `undefined` for a missing path.
- `realpathSync(path)` and `statSync` resolve the entries that report
  `isSymbolicLink()`. That is how the walker skips links back to an ancestor, so
  a link has to be reported as a link and not as the directory it points to.
- `readFileSync(path, { encoding: 'utf8' })` returns the content or throws. For
  `.gitignore` files the options also carry `flag: O_NOFOLLOW` where the
  platform has it.

Paths are absolute with forward slashes. An engine also asks about paths above
`cwd`: `.git` in each directory up to the repository root, then the `.gitignore`
files from that root down. Outside a repository that root is the file system
root.

To bundle globster for a browser, provide `node:path` and `process.platform` and
pass an `fs`. `node:fs` can then be an empty stub.

### Helpers and types

- `getGitRoot(dir)`: the root `createGitignore` would use for `dir`.
- `isDynamicPattern(pattern)`: whether picomatch reads `pattern` as a glob or a
  negation.
- `escapePath(path)`: escapes glob syntax in a literal path.
- The package exports `GlobOptions`, `GlobInputs`, `Gitignore`, `GitignoreDir`,
  `GlobExclude` and `FileSystemAdapter`.

## Why

Knip globs many times in one run and has to leave out what `.gitignore`
excludes. Before globster it used [tinyglobby][6] with every `.gitignore` line
rewritten into patterns for the `ignore` option. That had a price:

- Lines in `.gitignore` are not glob patterns. A line such as `.env` matches a
  dotenv file or a virtual environment directory, at any depth. As globs that
  takes two patterns, `**/.env` and `**/.env/**`, and every path that is kept is
  tested against both.
- The patterns lose Git's semantics. In Git the last matching rule wins, while
  the order of `ignore` patterns does not matter. In Git `!` re-includes, but
  not below an excluded directory, while a rewritten `!**/.github` applies
  inside every ignored directory too (`node_modules` included). So whenever a
  `!` rule was involved, Knip kept the affected patterns out of the walk, read
  directories Git skips and filtered the results afterwards.
- The `ignore` option needs every pattern before the first glob, so Knip walked
  the tree for `.gitignore` files up front.
- Each glob walked the tree again. One Knip run on Astro made 13.180 directory
  reads of 3140 distinct directories.

Globster is a glob walker with the ignore rules built in:

- There is no walk up front. The ignore rules are applied while walking, the way
  Git applies them: the last match wins, and `!` does not re-include below an
  excluded directory. Like Git, the engine reads no `.gitignore` inside an
  excluded directory.
- One listing per directory serves every glob on a walker. The same Astro run
  now makes 3103 directory reads of 3102 directories.
- A glob can report what its result depends on: the directories it listed, the
  files it read and the paths it found missing. With those, a cache knows when a
  stored result is still valid and a watcher knows when to glob again.

A Knip run on Sanity now makes 1655 directory reads where it made 11.343 read
attempts, and whole runs take up to 33% less time (see [Comparison in Knip][7]).

The [comparisons][8] also cover [tinyglobby with gitignore-filter][9], other
[gitignore engines][10] and Node.js [`fs.glob`][11] (which Node.js 20 lacks and
which is not fast and accurate yet in later versions).

## How

- One walker serves synchronous and asynchronous callers, with the same
  semantics and listings. `globSync` reads one directory at a time. `glob` reads
  the directories it walks concurrently, after resolving a pattern's literal
  leading directories one at a time. (Replaying Knip's glob calls took 11% to
  40% less time with `glob` than with `globSync`.)
- The walker keeps each listing for its lifetime, one per directory even when
  symbolic links lead to it. It also keeps the filtered listing for each
  combination of Git engine and exclusion callback, so queries that share both
  reuse each entry's verdict. (Replaying Knip's glob calls took 62% to 79% less
  time with `globSync` than with tinyglobby, and 71% to 83% less with `glob`
  ([Comparison in Knip][7]).)
- The walker enters a directory only when a pattern can still match below it.
- With case-sensitive matching, a literal path is looked up in a set of names
  per directory instead of matched by a regular expression. Same for a path that
  ends in one brace of alternatives below a literal directory (like
  `app/vite.config.{js,ts}`).
- When the walker lists a directory, the engine reads its `.gitignore` and
  derives the directory's rules from its parent's.

## Comparisons

### How it was measured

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

[tinyglobby][6] is great and you should probably use it, for its simpler API and
being more battle-tested. Yet Knip has specific needs (support for `.gitignore`
files and caching in session mode) and the amount of pre- and postprocessing and
performance hits using tinyglobby grew too large.

#### Comparison

Apples to apples, there's no significant difference. One call on a new walker in
a fresh process, `**/*.ts` excluding `**/node_modules/**`, the median of nine
runs in milliseconds on Node.js 26:

| Repository | `glob` | `globSync` | tinyglobby `glob` | tinyglobby `globSync` |
| ---------- | -----: | ---------: | ----------------: | --------------------: |
| Astro      |   42.1 |       81.5 |              44.4 |                  83.1 |
| Rolldown   |   54.6 |      116.0 |              58.9 |                 116.7 |
| Sentry     |   39.9 |       95.3 |              43.4 |                  95.2 |
| Sanity     |   22.5 |       46.9 |              23.2 |                  46.4 |

#### Comparison in Knip

Let's compare globster against tinyglobby + `.gitignore` walk upfront + result
filtering, i.e. what matters to Knip users. Median wall time of a whole Knip run
on Node.js 26 (in seconds), for Knip 6.49.0 (with tinyglobby) and with globster,
and peak RSS in MiB as before / after:

| Workload              | Plain, before | Plain, after | Warm `--cache`, before | Warm `--cache`, after | Peak RSS, plain | Peak RSS, warm |
| --------------------- | ------------: | -----------: | ---------------------: | --------------------: | --------------: | -------------: |
| DefinitelyTyped-tools |          0.59 |         0.50 |                   0.36 |                  0.34 |   208.7 / 187.3 |  168.8 / 154.5 |
| npmx.dev              |          3.49 |         3.31 |                   0.47 |                  0.44 |   682.7 / 675.8 |  195.0 / 190.3 |
| Astro                 |          1.75 |         1.41 |                   0.74 |                  0.66 |   497.4 / 469.0 |  219.7 / 207.5 |
| Rolldown              |          1.89 |         1.42 |                   0.69 |                  0.50 |   528.5 / 551.1 |  240.9 / 221.5 |
| Sentry                |          4.91 |         4.49 |                   1.06 |                  0.99 |   838.7 / 878.4 |  489.9 / 482.9 |
| Sentry, production    |          3.85 |         3.60 |                   0.91 |                  0.87 |   759.3 / 728.7 |  424.6 / 420.9 |
| Sanity                |          4.23 |         3.30 |                   1.76 |                  1.40 |   704.8 / 725.4 |  374.2 / 367.3 |

Up to 33% less time needed for full Knip runs. This matters, especially for
larger projects. Peak memory ranges from 10% lower to 5% higher, and is lower in
every warm run.

##### Breaking it down

Breaking this down to only the globby part. Median replay time in milliseconds
on Node.js 26, retained heap in MiB as `globSync` / tinyglobby, and peak RSS in
MiB as `globSync` / `glob` / tinyglobby:

| Workload              | `globSync` | `glob` | tinyglobby | Retained heap |              Peak RSS |
| --------------------- | ---------: | -----: | ---------: | ------------: | --------------------: |
| DefinitelyTyped-tools |       19.9 |   17.8 |       60.8 |     1.1 / 0.0 |   84.1 / 85.4 / 111.9 |
| npmx.dev              |       25.3 |   21.6 |      100.9 |     1.7 / 0.6 |   90.5 / 90.6 / 115.8 |
| Astro                 |      114.1 |   78.4 |      301.1 |     6.7 / 1.6 | 128.4 / 135.4 / 187.7 |
| Rolldown              |      151.6 |   99.7 |      442.8 |     7.6 / 1.1 | 131.2 / 140.9 / 201.7 |
| Sentry                |      140.5 |   84.5 |      467.9 |     6.1 / 0.8 | 133.0 / 139.5 / 199.7 |
| Sentry, production    |       77.5 |   47.5 |      241.8 |     5.2 / 0.0 | 113.1 / 120.2 / 187.2 |
| Sanity                |      110.7 |   88.1 |      524.2 |    11.6 / 0.0 | 153.4 / 155.4 / 209.9 |

Notes:

- Globster takes 62% to 83% less time while using up to 40% less memory.
- Over the 1729 calls of the first six workloads globster made 12.803 directory
  reads and 4 `stat` or `lstat` calls, against 37.232 and 58 for tinyglobby, and
  over the 751 Sanity calls 1.655 and 1, against 9.886 and 12. `glob` and
  `globSync` make the same calls.
- On Sanity, tinyglobby returns 415 fewer files for 15 of the 751 calls.

To be clear, outside Knip this is comparing apples with oranges considering
tinyglobby does what it's designed to do. Yet this is a large part of why Knip
moved from tinyglobby to globster.

### Node.js `fs.glob`

As much as I want to _use the platform™️_, it seems like Node.js isn't there
yet. Globster is modeled a bit after `fs.glob` with a glob patterns array and
the `cwd` and `exclude` options. Currently `fs.glob` lacks options such as `dot`
and `absolute`. Performance and accuracy leave room for improvement.

#### Node.js `fs.glob`, JavaScript engine (Node.js 26.13.1)

- With exclusions passed as an array, 30 of the 2006 calls returned different
  sets on Node.js 24 and 26. They missed 2764 paths, among them 2569 test files
  matched by Sentry's `(static|tests/js)/**/?(*.)+(spec|test).[jt]s?(x)` and 190
  hidden paths.
- Given Git's exact verdict in a string `exclude` callback, the 404 globs that
  apply `.gitignore` rules returned 2866 ignored paths and missed 2771 others:
  for some nested entries the callback receives only a base name.
- When the glob's `cwd` differs from the process's, the `Dirent` callback was
  not called for some patterns, and 3 of 9 directory reads opened directories
  that Git excludes ([#67961][12], and [#67268][13] for the native engine).
- With the string `exclude` callback, Astro, Rolldown and Sentry took 963, 2526
  and 2627 ms, against 114, 152 and 141 ms for globster.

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

| Engine                 | Errs in 76.5K entries | Errs in 2K random repos | Errs in 205 `ignore` cases | ns per entry, Sentry / Sanity | Packages installed |
| ---------------------- | --------------------: | ----------------------: | -------------------------: | ----------------------------: | -----------------: |
| globster               |                     0 |                       0 |                          0 |                     314 / 695 |                  2 |
| gitignore-filter 0.1.1 |                     0 |                       0 |                          7 |                  7946 / 16070 |                  2 |
| globby 16.2.4          |                     4 |                     172 |                         64 |                 15191 / 30006 |                 24 |
| fast-ignore 2.0.0      |                     0 |                       7 |                         43 |                   3944 / 6452 |                  3 |

- [`ignore`][14] 7.0.17 matches rules from one file against one path: it was
  right on all 205 of its own cases and on the 681 random repositories with a
  single `.gitignore`. Layering the files of a tree is up to the caller. One
  instance per file is wrong, because each instance checks parent directories
  against its own rules only: with `build/` at the root and `!build/` in
  `a/.gitignore`, the root instance ignores `a/build/x.js`, which Git keeps.
  Rebasing all rules into one instance is what `gitignore-filter` does.
- [`gitignore-filter`][15] matches Git on all entries and random repositories,
  and gets 7 of the 205 `ignore` cases wrong. It's 23 to 25 times slower per
  entry, and tries to read a `.gitignore` and checks for a `.git` in every
  directory. It rebases nested rules, so a `.gitignore` in a directory named
  `#build` or `!keep` turns into a comment or a negation. It does not report
  what a verdict read.
- [`globby`][16] reads no ancestor `.gitignore` or `info/exclude` in
  `isGitIgnoredSync`, which accounts for its 4 wrong entries. Its glob drops a
  file whose name matches a directory-only rule, such as a file named `build`
  for `build/`.
- [`fast-ignore`][17] throws on a reversed range like `[z-a]`, which Git
  accepts, gets the allowlist `*`, `!src/`, `!src/**` wrong, and cannot layer
  files: a later file cannot re-include. Its time includes rebasing all rules
  into one set and an attempt to read a `.gitignore` in every directory.

The remaining differences are listed under [Differences from Git][18].

#### tinyglobby with gitignore-filter

[gitignore-filter][15] plugs into the `fs` option of tinyglobby and drops
ignored entries as each directory is read, which removes the walk up front and
the rewritten patterns. With tinyglobby 0.2.17 and gitignore-filter 0.1.1 in
place of globster, and listings shared between globs through that same option,
Knip gave the same reports on Sentry, Sanity, Astro and TanStack Query. The main
reasons Knip does not use this pair include:

- Compared to using globster, whole Knip runs took up to 18% longer on a few
  ecosystem repos. The engine of gitignore-filter tests each entry against the
  rules of the whole repository rather than those of its directory ([Gitignore
  engines][10]).
- gitignore-filter does not report which files a verdict read. Knip would have
  to find them again itself to know when a cached result is stale.

#### `ignore` with directory handles

[`ignore`][14] could do the matching in globster's engine if it layered files.
To try it, `ignore` 7.0.17 was patched with a handle per directory, which takes
the rules of that directory's `.gitignore` and judges each entry by name. With
it in place of globster's matching, the engine agreed with Git on the 76.5K
entries above and Knip gave the same reports on Sentry and Sanity. Still,
globster keeps its own matching because:

- It's not faster. A new engine judging every entry of a walk took up to 33%
  longer or even 2.6 times as long on a few ecosystem repos. A handle tests each
  entry against every group of rules between negations in a file, where globster
  tests it against the rules that can match in its directory ([How][19]).
- It's not more accurate. Globster already matches Git on the entries, the
  random repositories and the 205 cases of `ignore` itself.
- It's not available. No release of `ignore` layers files, so globster would
  depend on a package it has to patch. Requests for nested `.gitignore` files
  have been pointed to packages built on top of `ignore` since 2017 ([#31][20],
  [#150][21]), and 7.0.17 has the same methods as 7.0.0 from December 2024.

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
  `git check-ignore --no-index`. Git never ignores a tracked file, but the index
  is not read: verdicts need no repository and do not change when a file is
  staged.
- Without a repository, `.gitignore` files apply from the filesystem root down,
  because nothing marks where the project starts. A copy without `.git`, such as
  a Docker build context or an unpacked archive, then still leaves out what they
  exclude. `git check-ignore` and `git status` do not run outside a repository.
- One engine applies its root's rules below the root, inside nested repositories
  and submodules too, so what the repository of a walk ignores stays ignored
  everywhere below it. `git check-ignore --no-index` agrees when run there.
  Inside a nested repository, Git applies only that repository's rules.
- Globster follows Git on all 205 cases from [ignore][14].
- Globster matches `?` against one UTF-16 code unit in both glob patterns and
  `.gitignore` rules. Git counts bytes in `.gitignore` rules, so the UTF-8
  filename `photo-é.jpg` matches `photo-?.jpg` in globster and `photo-??.jpg` in
  Git.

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
files are not read. Jujutsu also uses `.gitignore` files, so those apply. A
Jujutsu workspace without a `.git` entry has no repository root, and
`info/exclude` in its internal Git store is not read.

## License

Knip is free and open-source software licensed under the [ISC License][22].

[1]: https://knip.dev
[2]: https://github.com/micromatch/picomatch
[3]: #breaking-it-down
[4]: #gitignore
[5]: #exclude
[6]: https://superchupu.dev/tinyglobby
[7]: #comparison-in-knip
[8]: #comparisons
[9]: #tinyglobby-with-gitignore-filter
[10]: #gitignore-engines
[11]: #nodejs-fsglob
[12]: https://github.com/nodejs/node/pull/67961
[13]: https://github.com/nodejs/node/pull/67268
[14]: https://github.com/kaelzhang/node-ignore
[15]: https://github.com/BlairCurrey/gitignore-filter
[16]: https://github.com/sindresorhus/globby
[17]: https://github.com/fabiospampinato/fast-ignore
[18]: #differences-from-git
[19]: #how
[20]: https://github.com/kaelzhang/node-ignore/issues/31#issuecomment-338821971
[21]: https://github.com/kaelzhang/node-ignore/issues/150#issuecomment-2801709402
[22]: ./LICENSE
