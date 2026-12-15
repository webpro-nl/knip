import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/storybook-config-dir');

test('Find Storybook config in --config-dir', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert('old/main.ts' in issues.files);
  assert('client/storybook/index.ts' in issues.files);
  assert('client/storybook/vitest.setup.ts' in issues.files);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    processed: 7,
    total: 7,
  });
});
