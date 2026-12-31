import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/eslint11');

test('Find Babel plugins and presets in parser options and FlatCompat calls of ESLint flat config', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.unresolved['eslint.config.mjs']['babel-plugin-transform-class-properties']);

  assert.deepEqual(counters, {
    ...baseCounters,
    unresolved: 1,
    processed: 2,
    total: 2,
  });
});
