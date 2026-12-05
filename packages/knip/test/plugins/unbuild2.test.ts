import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/unbuild2');

test('Report an unbuild config with entries that are not a list as a load error', async () => {
  const options = await createOptions({ cwd });
  const { hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, true);
});
