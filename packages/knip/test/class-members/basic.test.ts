import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { skipClassMembers as skip } from '../helpers/typescript.ts';

const cwd = resolve('fixtures/class-members/basic');

test('Find unused class members', { skip }, async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.classMembers['iterator-generator.ts']['AbstractClassGen.unimplemented']);
  assert(issues.classMembers['members.ts']['MyClass.unused']);
  assert(issues.classMembers['members.ts']['MyComponentClass.bUnusedPublic']);
  assert(issues.classMembers['members.ts']['MyComponentClass.bWriteOnlyPublic']);
  assert(issues.classMembers['members.ts']['MyComponentClass.cUnusedProp']);
  assert(issues.classMembers['members.ts']['MyComponentClass.cWriteOnlyPublic']);
  assert(issues.classMembers['members.ts']['MyComponentClass.dUnusedMember']);
  assert(issues.classMembers['members.ts']['MyComponentClass.eUnusedStatic']);
  assert(issues.classMembers['members.ts']['MyComponentClass.unusedGetter']);
  assert(issues.classMembers['members.ts']['MyComponentClass.unusedSetter']);

  assert.deepEqual(counters, {
    ...baseCounters,
    classMembers: 10,
    processed: 5,
    total: 5,
  });
});

test('Find unused class members (isIncludeEntryExports)', { skip }, async () => {
  const options = await createOptions({ cwd, isIncludeEntryExports: true });
  const { issues, counters } = await main(options);

  assert(issues.classMembers['index.ts']['Parent.unusedMemberInEntry']);

  assert.deepEqual(counters, {
    ...baseCounters,
    classMembers: 11,
    processed: 5,
    total: 5,
  });
});
