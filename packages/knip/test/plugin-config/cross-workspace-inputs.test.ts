import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugin-config/cross-workspace-inputs');

test('Assign binaries, dependencies and configuration files to the correct workspace', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['docs/test/add.test.ts']);
  assert(!issues.unlisted?.['docs/vitest.docs.config.ts']?.['vitest-sonar-reporter']);
  assert.deepEqual(Object.keys(issues.binaries['package.json']), ['oxlint', 'eslint']);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 2,
    files: 1,
    processed: 9,
    total: 9,
  });
});

test('Assign binaries, dependencies and configuration files to the correct workspace (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { counters } = await main(options);
  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    processed: 3,
    total: 9,
  });
});
