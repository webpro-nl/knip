import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/nano-staged');

test('Find dependencies with the nano-staged plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.binaries['package.json']['eslint']);
  assert(issues.binaries['package.json']['prettier']);
  assert(issues.binaries['.nano-staged.js']['eslint']);
  assert(issues.binaries['.nano-staged.js']['prettier']);
  assert(issues.devDependencies['package.json']['nano-staged']);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 4,
    devDependencies: 1,
    processed: 1,
    total: 1,
  });
});

test('Find dependencies with the nano-staged plugin (--config and -c)', async () => {
  const cwd = resolve('fixtures/plugins/nano-staged-config-arg');
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.binaries['config/nano-staged.config.mjs']['eslint']);
  assert(issues.binaries['config/staged.json']['prettier']);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 2,
    processed: 1,
    total: 1,
  });
});

test('Find dependencies with the nano-staged plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 0,
    total: 0,
  });
});

test('Find dependencies with the nano-staged plugin (function config)', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/nano-staged-function') });
  const { issues, counters } = await main(options);

  assert(issues.binaries['nano-staged.mjs']['prettier']);
  assert(issues.devDependencies['package.json']['nano-staged']);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 1,
    devDependencies: 1,
    processed: 1,
    total: 1,
  });
});
