import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/vite');

test('Find dependencies with the Vite plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.equal('src/utils/format.ts' in issues.files, false);
  assert.equal('server/app.ts' in issues.files, false);
  assert.deepEqual(Object.keys(issues.files), ['src/styles/unused.scss']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 12,
    total: 12,
  });
});

test('Find dependencies with the Vite plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['src/styles/unused.scss']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 5,
    files: 1,
    processed: 10,
    total: 10,
  });
});
