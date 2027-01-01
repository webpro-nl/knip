import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/vitest-root');

test('Find config and tests in the --root directory of Vitest scripts', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), [
    'app/smoke/vitest.config.ts',
    'ci/index.test.ts',
    'src/index.test.ts',
  ]);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    processed: 12,
    total: 12,
  });
});

test('Use custom Vitest entry patterns in the --root directory of Vitest scripts', async () => {
  const options = await createOptions({ cwd });
  options.parsedConfig.vitest = { entry: ['*.check.ts'] };
  const { issues } = await main(options);

  assert(issues.files['e2e/index.test.ts']);
});
