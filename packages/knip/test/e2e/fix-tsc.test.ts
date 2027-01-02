import assert from 'node:assert/strict';
import { cp, mkdir, readFile, rename, symlink } from 'node:fs/promises';
import test from 'node:test';
import { join } from '../../src/util/path.ts';
import { substringBefore } from '../../src/util/string.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { exec } from '../helpers/exec.ts';
import { resolve } from '../helpers/resolve.ts';
import { tsc } from '../helpers/tsc.ts';

const fixtures = [
  'namespaces/barrel-namespace-chain',
  'entry/js',
  'types/typeof-class-in-type-alias',
  'fix',
  'fix-members',
  'fix-suppressions',
  'namespaces/ns-spread-reexport',
  'entry/package-entry-bare',
  're-exports/aliased-ns',
  're-exports/destructure-spread',
  're-exports/imported-in-signature',
  're-exports/recursive',
  're-exports/spread',
  'resolution/tsc-files-mode',
  'types/type-in-type',
  'types/type-in-value-export',
  'types/type-in-type-alias',
  'types/type-visibility',
  'types/typeof-in-type-alias',
  'infra/zero-config',
  'ignore-exports-used-in-file/re-export-specifier',
];

for (const name of fixtures) {
  test(`tsc clean before and after knip --fix: ${name}`, async () => {
    const cwd = await copyFixture(`fixtures/${name}`);
    await cp(resolve('fixtures/e2e-lib-consumer/tsconfig.json'), join(cwd, 'tsconfig.json'));

    const baseline = tsc(cwd);
    assert.equal(baseline.status, 0, `baseline tsc failed:\n${baseline.stdout}${baseline.stderr}`);

    const fix = exec('knip --fix --no-progress', { cwd });
    assert.match(fix.stdout, /\(removed\)/, `knip --fix removed nothing:\n${fix.stdout}\n${fix.stderr}`);

    const after = tsc(cwd);
    assert.equal(after.status, 0, `post-fix tsc failed:\n${after.stdout}${after.stderr}`);
  });
}

test('tsc clean before and after knip --fix: e2e-app-include-exports-used-in-signatures', async () => {
  const cwd = await copyFixture('fixtures/e2e-app-include-exports-used-in-signatures');

  const baseline = tsc(cwd);
  assert.equal(baseline.status, 0, `baseline tsc failed:\n${baseline.stdout}${baseline.stderr}`);

  const fix = exec('knip --fix --no-progress', { cwd });
  assert.match(fix.stdout, /\(removed\)/, `knip --fix removed nothing:\n${fix.stdout}\n${fix.stderr}`);

  const handler = await readFile(join(cwd, 'handler.ts'), 'utf8');
  assert.doesNotMatch(handler, /\bexport\s+interface\s+HandlerResult\b/);

  const after = tsc(cwd);
  assert.equal(after.status, 0, `post-fix tsc failed:\n${after.stdout}${after.stderr}`);
});

// FP-direction lib fixtures (knip must NOT strip names tsc still needs).
// The post-fix tsc emit on pkg/ or on the consumer catches violations as a
// declaration-emit error. TypeScript 7 prints `typeof fn` for an imported
// function in pkg/, so only the consumer needs the name there. It has to reach
// the module by a deep path, so the fixtures have no `exports` map. The exact code
// depends on shape (TS4023 cross-module is the most common; TS4081/4082 fire
// on same-module private names; TS4060/4063 on return/param positions). Test
// asserts on tsc exit status, not error code:
//   typed-exports             — explicit return-type annotations on exported values
//   export-star-as            — `export * as Ns from '…'` namespace re-export
//   arrow-inferred-return     — arrow with block body, no return type
//   call-forward-decl         — Identifier callee resolving to forward-declared local
//   member-call               — `obj.method()` member-expression callee
//   call-arg                  — Identifier as call argument at top level (`wrap(inner)`)
//
// FN-direction lib fixtures (knip must FLAG names tsc doesn't strictly
// need; post-fix file content must NOT contain the names in libFixtureRemovals):
//   as-cast-in-body           — `as T` / `<T>x` / `satisfies T` inside a function body
//   call-arg-in-body          — Identifier as call argument inside a function body
//   private-helper-param      - private callee params do not surface through exported inferred returns
const libFixtures = [
  'e2e-lib-typed-exports',
  'e2e-lib-export-star-as',
  'e2e-lib-arrow-inferred-return',
  'e2e-lib-call-forward-decl',
  'e2e-lib-member-call',
  'e2e-lib-call-arg',
  'e2e-lib-as-cast-in-body',
  'e2e-lib-call-arg-in-body',
  'e2e-lib-private-helper-param',
];

const libFixtureRemovals: Record<string, RegExp[]> = {
  'e2e-lib-arrow-inferred-return': [/export interface UnusedHandlerOptions/],
  'e2e-lib-call-forward-decl': [/export interface UnusedHelperOptions/],
  'e2e-lib-member-call': [/export interface UnusedHelperOptions/],
  'e2e-lib-call-arg': [/export interface UnusedHelperOptions/],
  'e2e-lib-as-cast-in-body': [/export interface InternalCast/, /export interface UnusedHelperOptions/],
  'e2e-lib-call-arg-in-body': [
    /export interface InternalActionA/,
    /export interface InternalActionB/,
    /export interface UnusedHelperOptions/,
  ],
  'e2e-lib-private-helper-param': [/export interface PrivateParam/, /export interface MemberParam/],
};

for (const name of libFixtures) {
  const pkgName = `@fixtures/${name}`;
  test(`consume built dist after knip --fix: ${name}`, async () => {
    const tmp = await copyFixture('fixtures/e2e-lib-consumer', 'knip-e2e-pkg-');
    const pkgDir = join(tmp, 'pkg');
    await cp(resolve(`fixtures/${name}`), pkgDir, { recursive: true });
    await rename(join(pkgDir, '_index.ts'), join(tmp, '_index.ts'));
    await mkdir(join(tmp, 'node_modules', substringBefore(pkgName, '/')), { recursive: true });
    await symlink(pkgDir, join(tmp, 'node_modules', pkgName), 'dir');

    const buildBaseline = tsc(pkgDir);
    assert.equal(buildBaseline.status, 0, `baseline build failed:\n${buildBaseline.stdout}${buildBaseline.stderr}`);

    const consumerBaseline = tsc(tmp);
    assert.equal(
      consumerBaseline.status,
      0,
      `baseline consumer failed:\n${consumerBaseline.stdout}${consumerBaseline.stderr}`
    );

    const fix = exec('knip --fix --no-progress', { cwd: pkgDir });
    assert.match(fix.stdout, /\(removed\)/, `knip --fix removed nothing:\n${fix.stdout}\n${fix.stderr}`);

    const removals = libFixtureRemovals[name];
    if (removals) {
      const contents = await readFile(join(pkgDir, 'src/handler.ts'), 'utf8');
      for (const pattern of removals) {
        assert.doesNotMatch(contents, pattern, `${name}: expected to remove ${pattern}`);
      }
    }

    const buildAfter = tsc(pkgDir);
    assert.equal(buildAfter.status, 0, `post-fix build failed:\n${buildAfter.stdout}${buildAfter.stderr}`);

    const consumerAfter = tsc(tmp);
    assert.equal(consumerAfter.status, 0, `post-fix consumer failed:\n${consumerAfter.stdout}${consumerAfter.stderr}`);
  });
}
