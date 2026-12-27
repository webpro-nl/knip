import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/react-cosmos');

test('Find dependencies with the react-cosmos plugin', async () => {
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});

test('Find fixtures and decorators in any directory with the react-cosmos plugin', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/react-cosmos-default') });
  const { issues, counters } = await main(options);

  assert(issues.files['src/button/unused.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 3,
    total: 3,
  });
});

test('Find fixtures inside and outside fixturesDir with the react-cosmos plugin', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/react-cosmos-fixtures-dir') });
  const { issues, counters } = await main(options);

  assert(issues.files['src/button/button.fixture.tsx']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 3,
    total: 3,
  });
});
