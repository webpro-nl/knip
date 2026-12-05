import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { isGitIgnored } from '../../src/util/glob.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/infra/gitignore-static-entry');

test('Obey a directory gitignore pattern for static entry paths', async () => {
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.equal(isGitIgnored(`${cwd}/dist/index.d.ts`), true);
  assert.equal(isGitIgnored(`${cwd}/index.ts`), false);
  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 1,
    total: 1,
  });
});
