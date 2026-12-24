import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/production/dev-entry-imported');

test('Do not report exports of a development entry file imported by production code', async () => {
  const { issues } = await main(await createOptions({ cwd, isProduction: true }));

  assert.deepEqual(issues.exports, {});
});
