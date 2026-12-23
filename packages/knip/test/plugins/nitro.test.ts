import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/nitro');

test('Find dependencies with the nitro plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.exports['server/utils/fn.ts']['unused']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 1,
    processed: 9,
    total: 9,
  });
});

test('Find entries in serverDir, and plugins and serverEntry from the root directory (nitro)', async () => {
  const cwd = resolve('fixtures/plugins/nitro-server-dir');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 4,
    total: 4,
  });
});

test('Find plugins with serverDir: false (nitro)', async () => {
  const cwd = resolve('fixtures/plugins/nitro-server-dir-false');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});

test('Find tasks without a config file (nitro)', async () => {
  const cwd = resolve('fixtures/plugins/nitro-no-config');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 1,
    total: 1,
  });
});

test('Find entries in server and the default server entry in the root directory with serverDir: true (nitro)', async () => {
  const cwd = resolve('fixtures/plugins/nitro-server-dir-true');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 3,
    total: 3,
  });
});
