import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/mise-task-templates');

test('Find package binaries and entry files in mise task templates that tasks extend', async () => {
  const { issues, counters } = await main(await createOptions({ cwd }));

  assert.deepEqual(Object.keys(issues.devDependencies['package.json'] ?? {}).sort(), ['eslint', 'release-it']);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 2,
    processed: 2,
    total: 2,
  });
});
