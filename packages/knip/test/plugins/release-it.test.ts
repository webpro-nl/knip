import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/release-it');

test('Find dependencies with the Release It plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.unlisted['.release-it.json']['@release-it/bumper']);
  assert(issues.unlisted['.release-it.json']['@release-it/conventional-changelog']);
  assert(issues.unlisted['config/release-it/beta.cjs']['@release-it/keep-a-changelog']);
  assert(issues.binaries['.release-it.json']['from-hook']);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 1,
    unlisted: 3,
    processed: 4,
    total: 4,
  });
});
