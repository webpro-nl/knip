import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/next-service-worker');

test('Find service workers registered from the Next.js public directory', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['lib/unused.js', 'public/unused.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 6,
    total: 6,
  });
});
