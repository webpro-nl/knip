# Plugins

## General

Read the writing-a-plugin docs first:

- [Writing A Plugin][1] — plugin responsibilities, lifecycle, `resolveConfig`
- [Inputs][2] — the `Input` type and helpers like `toEntry` and `toDependency`
- [Argument Parsing][3] — `Plugin.args` for binaries and arguments in scripts

## Implementation

- Consider implementing `resolve*` functions for custom plugin-specific needs.
  Leave regular module resolution and tracking imports, exports and external
  dependencies to the core routine.
- Keep filesystem access, globbing and module resolution out of plugins: return
  patterns and specifiers as inputs. Core caches them per config file, so a
  globbed file list goes stale under `--cache`.
- Keep fixes local to the plugin and its tests. Discuss changes to core modules,
  inputs, import flags, caches before implementing them.
- Use the existing plugin lifecycle. Do not add core machinery solely to carry
  one plugin's state.
- Return specifiers as the tool reads them and name the tool's base with an
  absolute `dir`. `toModule`, `toEntryPath` and `toConfig` resolve from it
  (default: the config file's directory); `toDependency` and `toBinary` use it
  to select the workspace; `toAlias` uses it as the base of its targets.
  `toEntry` resolves patterns from it (default: the workspace directory) and
  stays with the workspace that returned them; a negated entry pattern reaches
  only the plugin's entry patterns with the same base (`dir`, else the workspace
  directory). `toProject` is workspace-relative and ignores `dir`.
- A `**/` entry pattern stays out of descendant workspaces, unless it comes from
  a config file other than `package.json`.
- Use `toModule` for package-first resolution and `toEntryPath` for file-first
  resolution that ignores missing local files. Both can credit dependencies. Set
  `production: true` for production inputs.
- For a package, `production: true` means the shipped app or library loads it at
  runtime or bundles it. A package that only runs at build time stays a
  development input, even where its ecosystem lists it in `dependencies`.
- List the tool's package in `enablers` and leave out `isEnabled`: core enables
  the plugin when the workspace lists the package. File or manifest checks in
  `isEnabled` add I/O per workspace; reserve them for tools without a package,
  such as package managers, mise, Task or CI configs.
- Plugins add no dependencies to Knip, including a tool's own config parser. Say
  so early when a contribution needs one.
- When another plugin already loads the config file, read this tool's section
  from that loaded config instead of loading or parsing the file again (oxlint
  reads Vite+ `lint` from the loaded Vite config).
- When adding an option, flag or built-in name, read the tool's full list in its
  source and cover the forms real projects use: the CLI flag for a config option
  (`oxlint --type-aware` for `options.typeAware`), an older spelling
  (Stylelint's `--customSyntax`) and the other built-ins next to it.
- For a drop-in replacement of a tool, re-export the original plugin's `config`
  and `resolveConfig` (see `osls`, `tsrs`), so each tool keeps its own key.
- Choose the input type from [Inputs][2] and match production relevance to the
  nearest existing plugin. A value documented as a package name is a dependency,
  not `toConfig`.
- Emit `#` subpath imports like any other specifier: core resolves them through
  `package.json#imports`, marks the key as used and credits a package target.
- For a loaded shared config, such as an extended preset, set
  `isFilterTransitiveDependencies` so the preset's own dependencies don't become
  the project's (see prettier, metro, webpack).
- Flag re-derived facts core owns, such as the set of declared dependencies from
  `options.manifest` and `rootManifest`.
- Cross-workspace cases are core's job. Look up declared packages in the current
  workspace's manifest only: core credits ancestor workspaces itself, except
  under `--strict`. For a command that runs elsewhere, set `dir` on its inputs
  and don't rebuild the tool's project graph.
- Count as used only what the tool loads. Read the names from its config instead
  of crediting every installed package that matches a naming convention, and
  leave out what the tool skips, so leftovers stay reported.
- Don't validate config values or add code for shapes the tool itself rejects.

## Creating a new plugin

- Come up with a kebab-cased `name`.
- Run `pnpm create-plugin --name [name]` from `packages/knip`. Use `--force` if
  files already exist from a partial run.
- Clean up the generated template: remove unused arrays (`config`, `entry`,
  `production`), `resolveConfig`, and `types.ts` if not needed. When a module in
  `src/types/` already describes the tool, extend it instead of `types.ts`.
- Consult similar plugins and the tool's website before implementation.
- Below the imports, link the tool's docs in a comment (see template). It's the
  single source of truth for upstream references; link the tool's source (pinned
  to a tag or commit) for behavior the docs don't cover.
- Run tests individually first: `bun test test/plugins/[name].test.ts`

## `entry` and `config`

- `entry` — files to mark as entries but not parse (e.g. `src/routes/**/*.tsx`).
  Core handles module graph; `resolveConfig` / `resolveFromAST` does not run.
- `config` — files the plugin parses to extract references (inputs, entries,
  plugins, etc.). `resolveConfig` / `resolveFromAST` run on these; they're
  auto-added as entries.
- List every config file location the tool searches, taken from its discovery
  code (e.g. cosmiconfig `searchPlaces`), and link that code in the top comment.
- A `config` pattern that starts with `**/` makes Core leave out gitignored
  files and ignored workspaces for that plugin. Without one it reads them, like
  `lefthook-local.yml`.
- Without `resolveConfig` or `resolveFromAST`, use `entry`, not `config`. Core
  only adds `config` files as entries anyway, after a wasted parse, and the docs
  would claim the plugin reads them. `args.config` works without `config`. Only
  files Knip can parse need an entry; JSON, YAML and extensionless rc files add
  nothing.
- Leave out patterns Knip already covers globally, such as `index.*`.
- Match the tool's scan depth. For instance, where Nuxt reads `plugins/*` and
  `plugins/*/index`, `plugins/**/*` turns an unimported helper below them into
  an entry and hides it from the unused files report (#2312).
- Keep brace alternatives within one path segment. An alternative containing `/`
  (`{mise,.config/mise}/conf.d/*.toml`) disables directory pruning.

## `resolveConfig` and `resolveFromAST`

Prefer `resolveFromAST` (fast, AST-only, no execution) over `resolveConfig`
(loads and executes the config). Use `resolveConfig` when the config is JSON or
when execution is unavoidable (e.g. function configs).

Keep `resolveFromAST` to static values. Avoid too many dynamic code patterns
such as dynamic imports and spreads. When values depend on such patterns,
consider `resolveConfig` to read them from the loaded config, and keep
`resolveFromAST` for values the loaded config doesn't expose. Removing a single
false positive does not always justify the additional complexity.

Follow imported modules only where they provably form the config value; don't
follow widely. Read a value from the exported config and its documented nesting,
not from every object with a matching key. `toConfig` is for a tool's own config
files, not for modules a config imports.

Core adds the static `entry` and `production` patterns only while no config file
other than `package.json` has been found or handed over for a plugin with
`resolveConfig` or `resolveFromAST`. `resolveConfig` should include `entry` and
`production` items, either from the parsed config or the plugin defaults (so
they can be overriden). Include the default `entry` and `production` in the
plugin export for the docs generator.

See `tsdown`, `rollup`, `rolldown` for simple `resolveFromAST` examples using
`collectPropertyValues`. See `ast-helpers.ts` for available utilities.

## Path resolution

- `dir` should be absolute (`options.cwd`, `options.configFileDir` or
  `options.rootCwd`): workspace assignment prefix-matches absolute workspace
  directories, so a relative `dir` falls back to the workspace of the file the
  input came from, without a warning.
- Do not join `options.cwd` onto a specifier that may be a package name. For
  patterns from another base, `join(base, literal)` is fine for values you
  control; use `toAbsolute(value, base)` when a config value may already be
  absolute, because `join` would prefix it again, and keep a leading `!` in
  front.
- Root-relative values (Nx `{workspaceRoot}`, GitHub Actions
  `working-directory`) use `options.rootCwd` as the base. Commands passed to
  `getInputsFromScripts` are text: expand placeholders into path strings before
  parsing them (see the `nx` plugin).

## Script parsing

Read [SCRIPT-PARSING.md][4] before changing or reviewing `Plugin.args` or
command discovery. It covers evidence from real scripts, parsing ownership,
`getInputsFromScripts` options, shell text versus argv, and verification. The
[Argument Parsing reference][3] describes the available options.

## Compilers (`registerCompilers`)

Non-JS/TS files (`.css`, `.mdx`, `.vue`) are invisible until a compiler
registers their extension: it makes `**/*.<ext>` project files (unreferenced →
unused) and extracts imports so refs are followed. Built-ins (`src/compilers/`:
mdx/scss/less/ stylus) auto-enable on a known dependency; plugins gate on
`hasDependency`. Regex extractors, not parsers. The same scope and tradeoffs
apply when adding new compilers; read [COMPILERS.md][5] first.

`registerEntryCompiler` registers a compiler that reads entry files only and
adds no project extension. Core applies it only where the plugin is enabled,
also through an ancestor workspace, so it needs no gate. A plugin that returns
HTML pages as entries (Vite, Parcel, webpack, Bun) registers `compilers/html.ts`
this way. It then compiles every entry with that extension in the workspace,
whichever plugin or `entry` pattern selected it. Return HTML as entries only for
pages such a tool serves: a module script in an Eleventy template points into
Eleventy's output and is reported as unresolved.

## Visitors (`registerVisitors`)

Library-specific AST patterns that generic traversal misses are caught by
visitors in core's single walk. A `create*Visitor(ctx)` feeds the graph via
`ctx`: `addImport` (knex, pino), `addImportGlob` (vite `import.meta.glob`,
webpack/rspack `require.context`), `addScript` (execa, nano-spawn),
`markExportRegistered` (custom elements: lit/fast/stencil/catalyst).
Enabled-only, zero cost when off. Factories in `plugins/[name]/visitors/`,
shared in `_custom-elements/`.

Visitors collect syntax facts through `ctx`. Keep filesystem access, discovery,
and module resolution outside AST traversal; discuss unavoidable exceptions
first. To match calls of an imported API, use `findImportedCalls` from
`ast-helpers.ts`; matching raw identifiers in source order turns unrelated calls
into graph facts.

## Source mapping (`resolveOutDirs`)

Core maps `package.json` entry fields and resolved imports from `outDir` back to
source, using `{ srcDir, outDir }` pairs from `tsconfig.json` and
`resolveOutDirs`. Implement it only for a build tool whose output directory
`tsconfig.json` does not describe (`svelte-package`, Embroider `addon-dev`). It
runs before config files are loaded, so read the tool's options from
`manifest.scripts`. Don't guess: a pair redirects every `package.json` entry
under its `outDir`, with or without a source file.

For a literal path into build output, `toEntryPath` prefers the mapped source
and checks the selected file against `.gitignore`. For `toEntry` patterns,
return a pattern for the source location (see `oclif`). A literal path in the
static `entry` and `production` arrays is included even when gitignored; use it
for generated source files only.

## Fixtures

See [TESTS.md][6] for fixture conventions, including plugin fixtures.

[1]: ../packages/docs/src/content/docs/writing-a-plugin/index.md
[2]: ../packages/docs/src/content/docs/writing-a-plugin/inputs.md
[3]: ../packages/docs/src/content/docs/writing-a-plugin/argument-parsing.md
[4]: ./SCRIPT-PARSING.md
[5]: ./COMPILERS.md
[6]: ./TESTS.md#plugin-fixtures
