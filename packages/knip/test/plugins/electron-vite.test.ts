import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/electron-vite');

test('Find literal entry files with the electron-vite plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['src/preload/index.ts', 'src/preload/v/bridge.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 10,
    total: 10,
  });
});
