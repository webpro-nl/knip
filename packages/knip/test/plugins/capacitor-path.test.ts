import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/capacitor-path');

test('Find native projects at custom Capacitor platform paths', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.dependencies['package.json']['lodash']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
  });
});

test('Find native projects at custom Capacitor platform paths (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert(issues.dependencies['package.json']['lodash']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
  });
});
