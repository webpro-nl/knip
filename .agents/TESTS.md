# Tests

`packages/knip/test`, fixtures in `packages/knip/fixtures`. Most tests run
`main()` on a fixture directory and assert on the returned `counters`/`issues`.

## Convention

`test/<theme>/<leaf>.test.ts` ↔ `fixtures/<theme>/<leaf>`, passed as
`resolve('fixtures/<theme>/<leaf>')` — `resolve` anchors at `packages/knip`, so
the path is explicit, not relative to the test file.

- A theme's base test uses the leaf `basic`.
- `cli/`, `fix/`, `e2e/` intentionally reuse other themes' fixtures by their
  full path (they test the reporter/fixer/toolchain, not the fixture).
- Runtimes and platforms walk directories in different orders, so issue maps
  like `issues.files` have no stable key order. Sort the keys before comparing
  more than one.
- Assert `assert.deepEqual(counters, { ...baseCounters, ...expected })`.
  `baseCounters` zeroes every issue type, so assert on `issues.*` only for a
  non-zero count or a specific identifier. Leave out empty checks such as
  `assert.deepEqual(Object.keys(issues.files), [])`: the `counters` assertion
  already covers them.
- Give each condition a change adds a case that fails without it. Remove or
  invert them one at a time: reverting the whole change doesn't show which ones
  are covered. Options on an input count too: `production: true` needs a run
  with `isProduction: true`, and `dir` or `optional` a case that changes without
  it.
- `counters.total` counts project files and `processed` analyzed files; neither
  counts findings.

## Structure & placement

Tests vary along four axes (mechanism · issue-type · config · scope) that a flat
name can't capture. Each test is filed by its subject, first match wins — this
is also the map:

1. Mechanism — graph construction / reference-following; asserts `counters`:
   `re-exports`, `imports`, `namespaces`, `resolution`
   (tsconfig/subpath/module-resolution), `compilers`, `language`
   (jsx/jsdoc/commonjs/custom-elements).
2. Issue type — a reported finding (`issues.*`): `exports`, `dependencies`
   (incl. peer, catalog, binaries), `types` (incl. enum members, dts).
3. Config / mode: `entry`, `ignore`, `ignore-exports-used-in-file`,
   `tags-hints`, `plugin-config` (plugin entry & script parsing), `infra`
   (gitignore, zero-config).
4. Scope: `workspaces` — only when the test is _about_ monorepo orchestration; a
   workspace merely used to exercise a mechanism/issue stays with it (leaf
   carries `-workspace`).

So `imports` (does knip follow a syntax → `counters`) and `exports` (is an
unused export reported → `issues`) are different axes, not competing categories.

Outside the axis, by their own conventions: `plugins/` (one+ per plugin), `cli/`
(flags & reporters via `exec`), `fix/` (`--fix` via `copyFixture`), `e2e/` (tsgo
round-trip), `util/` & `graph-explorer/` (unit, no fixtures), `session/`.

## Fixtures

- Extend an existing fixture whenever possible; several tests may share one
  (e.g. a default and an `isProduction` run). Add a fixture only for a scenario
  that can't coexist with existing ones, like a function vs an object config
  export.
- Use descriptive names like `module.ts` and `barrel.ts`, or a theme such as
  fruits or animals to show relation/hierarchy. Avoid `foo` and other vague
  names.
- Use empty files when sufficient (e.g. to verify an import specifier or entry
  file).
- Use committed fixtures; don't generate fixture files at test time. Ignored
  files and nested `.gitignore` files can be force-added.
- Don't stretch a regression fixture whose shape exercises a specific heuristic;
  add a minimal fixture for the new bug instead.
- In workspace fixtures, cross-workspace imports reach source only through the
  package's `exports` or committed `node_modules` symlinks. With only `main` the
  edge silently drops, so confirm it before debugging analysis.

### Plugin fixtures

- Plugin fixtures live in `fixtures/plugins/<plugin-name>*`.
- Write readable tests. Cover a new config location with one or a few cases in a
  committed fixture; don't enumerate every supported location, loop over cases
  or generate config files at test time. Accepted loops are single
  `[false, true]` flags.
- Use non-default file names in config fields (e.g. `input: 'src/app.ts'`, not
  `'index.ts'` or `'main.ts'`) so the test verifies the plugin resolves them;
  default entry patterns would pick those up regardless.
- Keep function config fixtures realistic: check parameters in branch conditions
  so a wrong value leaves an entry file unused. Don't `throw` to assert
  parameters (an error drops all inputs of that config); reserve it for what
  counters can't observe, like call counts.
- Put files a config references where the config file's own directory wouldn't
  resolve them, so the test exercises the plugin's path base.
- Cover a plugin's `args` with a script in the fixture's `package.json`, which
  also shows that the files and packages end up as used. Keep
  `test/util/get-inputs-from-scripts.test.ts` for the shared parser.
- Check that package names in plugin fixtures exist on npm; use `"*"` version.

## Running

`scripts/run-test.js` globs files and hands the list to `bun test` /
`node --test` (`--runtime`, default bun). CLI tests use `src/cli.ts` on bun but
`dist/cli.js` on node; run `pnpm build` first, since a stale `dist` silently
reports old behavior. Spawn the CLI only through the `exec` helper in
`test/helpers/exec.ts`; a hand-rolled `spawnSync` of `src/cli.ts` breaks on the
Node 20 CI legs. `pnpm build` type-checks `src` only, so type-check changed
tests apart.

- default → `test/**/*.test.ts`
- `--smoke` → `test/!(cli|e2e|fix)/**` — everything except the heavy integration
  groups (`cli` spawns the CLI, `e2e` runs tsgo, `fix` mutates copies); the
  negation auto-includes any new theme dir, so one can't silently fall out of
  smoke.
- `--e2e` → `test/e2e/**`

Reporter, `--fix`, or format changes need the full `pnpm build && pnpm test`.
