import assert from 'node:assert/strict';
import { lstatSync } from 'node:fs';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/resolution/module-suffixes');

test('Resolve relative imports using the moduleSuffixes of their workspace', async () => {
  const options = await createOptions({ cwd });
  const { counters, issues } = await main(options);

  assert.deepEqual(Object.keys(issues.unresolved['index.ts'] ?? {}), ['./phantom']);
  assert.deepEqual(Object.keys(issues.unresolved['strict/index.ts'] ?? {}).sort(), ['./fallback.ts', './phantom']);
  assert.deepEqual(Object.keys(issues.files).sort(), [
    'dir/index.ts',
    'dots/index.ts',
    'empty/foo.ios.ts',
    'foo.native.ts',
    'foo.ts',
    'mixed.ios.tsx',
    'phantom.ios/index.ts',
    'plain/foo.ios.ts',
    'strict/fallback.ts',
    'strict/foo.ts',
    'strict/phantom.native/index.ts',
  ]);
  assert.deepEqual(counters, {
    ...baseCounters,
    files: 11,
    unresolved: 3,
    processed: 27,
    total: 27,
  });
});

const symlinkCwd = resolve('fixtures/resolution/module-suffixes-symlink');

const testIf = lstatSync(join(symlinkCwd, 'alias')).isSymbolicLink() ? test : test.skip;

testIf('Resolve suffixed files through symlinked directories to their real path', async () => {
  const options = await createOptions({ cwd: symlinkCwd });
  const { counters, issues } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['target/foo.ts']);
  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 3,
    total: 3,
  });
});
