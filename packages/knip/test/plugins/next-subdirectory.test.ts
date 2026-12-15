import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/next-subdirectory');

test('Find entry files when next is started in a subdirectory', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert('docs/app/_components/ui/page.tsx' in issues.files);
  assert('web/src/app/route.js' in issues.files);
  assert('web/src/app/unused.ts' in issues.files);
  assert('loader.cjs' in issues.files);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 4,
    processed: 10,
    total: 10,
  });
});
