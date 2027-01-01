import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

test('Find dependencies with the Lighthouse CI plugin', async () => {
  const cwd = resolve('fixtures/plugins/lighthouse-ci');
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert('scripts/unused.cjs' in issues.files);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 4,
    total: 4,
  });
});

test('Find dependencies with the Lighthouse CI plugin (json, without puppeteer and server packages)', async () => {
  const cwd = resolve('fixtures/plugins/lighthouse-ci-json');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 1,
    total: 1,
  });
});
