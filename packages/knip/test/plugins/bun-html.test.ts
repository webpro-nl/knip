import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/bun-html');

test('Find entries from HTML pages passed to Bun', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  // Known false negative: Bun leaves an inline script in the page and does not bundle `src/inline.ts`.
  assert.deepEqual(Object.keys(issues.files), ['src/unused.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 9,
    total: 9,
  });
});

test('Keep the Bun dev server page out of production', async () => {
  const { issues } = await main(await createOptions({ cwd, isProduction: true }));
  assert.deepEqual(Object.keys(issues.files).sort(), ['src/dev.ts', 'src/unused.ts']);
});
