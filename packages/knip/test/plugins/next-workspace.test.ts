import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/next-workspace');

test('Load and resolve Next.js config from the workspace directory', async () => {
  const initialCwd = process.cwd();
  const options = await createOptions({ cwd });
  const { issues, counters, hasConfigLoadErrors } = await main(options);

  assert.equal(process.cwd(), initialCwd);
  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(issues.files, {});
  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 4,
    total: 4,
  });
});
