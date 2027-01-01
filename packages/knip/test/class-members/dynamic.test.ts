import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { skipClassMembers as skip } from '../helpers/typescript.ts';

const cwd = resolve('fixtures/class-members/dynamic');

test('Find class members used without a direct reference', { skip }, async () => {
  const options = await createOptions({ cwd, includedIssueTypes: ['classMembers'] });
  const { issues, counters } = await main(options);

  assert(issues.classMembers['models.ts']['Serialized.unusedMethod']);
  assert(issues.classMembers['models.ts']['Spread.unusedMethod']);
  assert(issues.classMembers['models.ts']['Literal.unused']);
  assert(issues.classMembers['models.ts']['Assigned.written']);
  assert(issues.classMembers['models.ts']['Runner.unused']);

  assert.deepEqual(counters, {
    ...baseCounters,
    classMembers: 5,
    processed: 2,
    total: 2,
  });
});
