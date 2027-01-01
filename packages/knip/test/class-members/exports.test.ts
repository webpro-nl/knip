import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { skipClassMembers as skip } from '../helpers/typescript.ts';

const cwd = resolve('fixtures/class-members/exports');

test('Find unused members of classes exported by specifier, expression or default', { skip }, async () => {
  const options = await createOptions({ cwd, includedIssueTypes: ['classMembers'] });
  const { issues, counters } = await main(options);

  assert(issues.classMembers['classes.ts']['Before.unused']);
  assert(issues.classMembers['classes.ts']['Alias.unused']);
  assert(issues.classMembers['classes.ts']['Expression.unused']);
  assert(issues.classMembers['classes.ts']['Twice.unused']);
  assert(issues.classMembers['default.ts']['default.unused']);

  assert.deepEqual(counters, {
    ...baseCounters,
    classMembers: 5,
    processed: 3,
    total: 3,
  });
});
