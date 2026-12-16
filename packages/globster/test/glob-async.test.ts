import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import test from 'node:test';
import { createGitignore } from '../src/gitignore.ts';
import { glob, globSync, GlobWalker, type GlobInputs, type GlobOptions } from '../src/glob-walker.ts';
import { join } from '../src/path.ts';
import { createTree, resolve } from './fixtures.ts';

const skipIfBun = typeof Bun !== 'undefined' ? test.skip : test;

const routes = resolve('../../knip/fixtures/entry/route-segments');
const ignores = resolve('fixtures/gitignore');

const createInputs = (): GlobInputs => ({ directories: new Set(), files: new Set(), missing: new Set() });

test('glob returns the paths of globSync', async () => {
  const cases: [string, string[], Omit<GlobOptions, 'cwd'>][] = [
    [routes, ['**/*.ts'], {}],
    [routes, ['**/*.ts', '!src/app/**'], { dot: true }],
    [routes, ['src/app/*/page.ts', 'a/**'], { absolute: true }],
    [routes, ['**'], { onlyDirectories: true }],
    [routes, ['**/*.TS'], { caseSensitiveMatch: false }],
    [ignores, ['**/*'], { dot: true }],
    [ignores, ['packages/app/**/*.ts', 'generated/**'], {}],
  ];
  for (const [cwd, patterns, options] of cases) {
    const message = `${patterns.join(' ')} ${JSON.stringify(options)}`;
    const expected = new GlobWalker().globSync(patterns, { ...options, cwd, gitignore: createGitignore(cwd) });
    const actual = await new GlobWalker().glob(patterns, { ...options, cwd, gitignore: createGitignore(cwd) });
    assert.deepEqual(actual, expected, message);
    assert.deepEqual(await glob(patterns, { ...options, cwd }), globSync(patterns, { ...options, cwd }), message);
  }
  assert.deepEqual(
    await glob(['**/*'], { cwd: ignores, gitignore: true }),
    globSync(['**/*'], { cwd: ignores, gitignore: true })
  );
});

skipIfBun('glob reads each directory once and reports the inputs of globSync', async t => {
  const patterns = ['**/*.ts', 'src/**/*.ts'];
  const inputs = createInputs();
  const syncReads = t.mock.method(fs, 'readdirSync');
  const asyncReads = t.mock.method(fs, 'readdir');
  syncBuiltinESMExports();
  try {
    new GlobWalker().globSync(patterns, { cwd: routes, inputs });
    const reads = syncReads.mock.callCount();
    syncReads.mock.resetCalls();
    const walker = new GlobWalker();
    const asyncInputs = createInputs();
    await Promise.all([
      walker.glob(patterns, { cwd: routes, inputs: asyncInputs }),
      walker.glob(['src/**/*.ts'], { cwd: routes }),
    ]);
    assert.equal(syncReads.mock.callCount() + asyncReads.mock.callCount(), reads);
    assert(asyncReads.mock.callCount() > 0);
    assert.deepEqual(asyncInputs, inputs);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test(
  'glob skips an unreadable directory and reports the read error',
  { skip: process.platform === 'win32' || process.getuid?.() === 0 },
  async t => {
    const root = await createTree(t, { 'a/x.ts': '', 'locked/y.ts': '' });
    fs.chmodSync(join(root, 'locked'), 0o000);
    try {
      const inputs = createInputs();
      assert.deepEqual(await new GlobWalker().glob(['**/*.ts'], { cwd: root, inputs }), new Set(['a/x.ts']));
      assert.equal(inputs.readError, true);
    } finally {
      fs.chmodSync(join(root, 'locked'), 0o755);
    }
  }
);
