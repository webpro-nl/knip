import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { skipClassMembers as skip } from '../helpers/typescript.ts';

const cwd = resolve('fixtures/class-members/compilers');

test('Find class members used in non-TypeScript files', { skip }, async () => {
  const options = await createOptions({ cwd, includedIssueTypes: ['classMembers'] });
  const { issues, counters } = await main(options);

  assert(issues.classMembers['store.ts']['Store.unused']);

  assert.deepEqual(counters, {
    ...baseCounters,
    classMembers: 1,
    processed: 3,
    total: 3,
  });
});
