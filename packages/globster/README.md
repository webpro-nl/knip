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

const files = walker.globSync(['src/**/*.ts', '!**/*.test.ts'], { cwd, gitignore });
const isIgnored = gitignore.isIgnored(`${cwd}/dist/index.js`);
```

`cwd` must be an absolute path and `patterns` an array, or a `TypeError` is
thrown. Point queries take absolute POSIX paths. Create a walker and an engine
for each run so they see changes on disk.

## API

### `globSync(patterns, options)`

Standalone version of `walker.globSync`, with the same options. Each call uses a
new walker, so nothing is shared between calls: reuse a `GlobWalker` to share
listings. `gitignore: true` creates the engine for `cwd`.

### `new GlobWalker()`

`walker.globSync(patterns, options)` and `globSync(patterns, options)` each
return a fresh `Set<string>` of paths matching the [picomatch][2] globs.

Patterns are relative to `cwd` and can start with `../` or be absolute. A
trailing slash limits a pattern to directories, so it matches only with
`onlyDirectories`.

- `cwd` sets the base directory for patterns and relative results.
- `gitignore` applies the rules from a `createGitignore` engine and prunes
  ignored directories.
- `exclude(dir, name)` returns `true` to skip an entry.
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

A leading `!` excludes matches. As with `exclude` in `fs.glob`:

- An exclusion that matches a directory also excludes what is below it:
  `!src/*` excludes `src/a/b.ts`.
- Exclusions are relative to `cwd`: `!**/__tests__/**` keeps
  `../pkg/__tests__/a.ts`, and `!../**/__tests__/**` excludes it.
- Without `dot`, exclusions do not match dot paths: `!**/*.yml` keeps
  `.github/ci.yml` from `.github/**/*.yml`.
- A trailing slash also excludes files: `!dist/` excludes a file named `dist`.

`walker.hasGitignore(dir)` reports whether the cached listing contains a
`.gitignore` file. It returns `undefined` for a directory the walker has yet to
list.

The walker skips files and directories named `.git` unless the pattern names
`.git` before its first glob segment. For example, `.git/hooks/*` and
`sub/.git/**` enter the named directory. Both `**/.git/hooks/*` and
`{.git,.husky}/hooks/*` skip `.git`.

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

## Differences from git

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
- This engine agrees with git on all 205 cases from [ignore][3].
- Git matches `axb` against `a[!\/]b`. This engine splits that pattern at the
  slash and misses the match.

## Git and other version control systems

The ignore rules come from git's ignore files: the `.gitignore` in each
directory and `info/exclude`. The package never runs git and reads no git
configuration or environment variables, so `GIT_DIR`, `GIT_WORK_TREE` and
`GIT_CEILING_DIRECTORIES` have no effect. Use the `exclude` function to skip
entries.

Like Git, symbolic links to `.gitignore` files are not followed.

The repository root is the nearest ancestor directory with an entry named
`.git`. The entry is not validated: an empty `.git` directory counts. Without
one, the `.gitignore` files of all ancestor directories apply, including those
above the project.

A walk skips files and directories named `.git` unless the pattern names `.git`
before its first glob segment. Directories of other version control systems,
such as `.hg`, `.svn`, `.sl` and `.jj`, are walked like any other directory, and
their own ignore files are not read. Jujutsu also uses `.gitignore` files, so
those apply. A Jujutsu workspace without a `.git` entry has no repository root,
and `info/exclude` in its internal git store is not read.

[1]: https://knip.dev
[2]: https://github.com/micromatch/picomatch
[3]: https://github.com/kaelzhang/node-ignore
