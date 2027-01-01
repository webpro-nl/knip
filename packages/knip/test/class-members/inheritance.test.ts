import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { skipClassMembers as skip } from '../helpers/typescript.ts';

const cwd = resolve('fixtures/class-members/inheritance');

test('Find class members used through base classes and interfaces of subclasses', { skip }, async () => {
  const options = await createOptions({ cwd, includedIssueTypes: ['classMembers'] });
  const { issues, counters } = await main(options);

  assert(issues.classMembers['runner.ts']['BaseRunner.stop']);
  assert(issues.classMembers['runner.ts']['BaseRunner.reset']);
  assert(issues.classMembers['runner.ts']['FastRunner.reset']);

  assert.deepEqual(counters, {
    ...baseCounters,
    classMembers: 3,
    processed: 2,
    total: 2,
  });
});
