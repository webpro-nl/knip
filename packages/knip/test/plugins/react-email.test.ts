import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/react-email');

test('Find dependencies with the react-email plugin', async () => {
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 5,
    total: 5,
  });
});

test('Find dependencies with the react-email plugin (v6)', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/react-email-v6') });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 5,
    total: 5,
  });
});

test('Keep templates of the react-email plugin that production code imports (production)', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/react-email-v6'), isProduction: true });
  const { issues, counters } = await main(options);

  assert(issues.dependencies['package.json']['react-email']);
  assert(issues.exports['src/components.tsx']['Link']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    exports: 1,
    processed: 4,
    total: 5,
  });
});
