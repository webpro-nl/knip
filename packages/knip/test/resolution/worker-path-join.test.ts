import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/resolution/worker-path-join');

test('Resolve paths joined to the module directory', async () => {
  const options = await createOptions({ cwd });
  const { counters, issues } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), [
    'plugins/index.js',
    'scripts/aliased-path-helper.js',
    'scripts/bare.js',
    'scripts/cwd.js',
    'scripts/function-const.js',
    'scripts/other-base.js',
    'scripts/other-name.js',
    'scripts/shadowed.js',
    'types/readme.d.ts',
    'workers/absolute.js',
    'workers/const-directory.js',
    'workers/dynamic.js',
    'workers/not-dirname.js',
  ]);
  assert(issues.exports['scripts/cli.mjs']['unused']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 13,
    exports: 1,
    processed: 39,
    total: 39,
  });
});
