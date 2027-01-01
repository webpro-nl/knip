import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { skipClassMembers as skip } from '../helpers/typescript.ts';

const cwd = resolve('fixtures/class-members/workspaces');

test('Find class members across workspaces', { skip }, async () => {
  const options = await createOptions({ cwd, includedIssueTypes: ['classMembers'], isIncludeEntryExports: true });
  const { issues, counters } = await main(options);

  assert(issues.classMembers['packages/api/src/user.ts']['User.unused']);
  assert(issues.classMembers['packages/client/src/session.ts']['Session.idle']);

  assert.deepEqual(counters, {
    ...baseCounters,
    classMembers: 2,
    processed: 4,
    total: 4,
  });
});
