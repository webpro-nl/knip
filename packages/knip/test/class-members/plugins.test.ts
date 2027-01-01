import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { skipClassMembers as skip } from '../helpers/typescript.ts';

const cwd = resolve('fixtures/class-members/plugins');

test('Skip class members used by frameworks', { skip }, async () => {
  const options = await createOptions({ cwd, includedIssueTypes: ['classMembers'] });
  const { issues, counters } = await main(options);

  assert(issues.classMembers['src/cats.controller.ts']['CatsController.logged']);
  assert(issues.classMembers['src/cats.service.ts']['CatsService.quoted-name']);
  assert(issues.classMembers['src/cats.service.ts']['CatsService.unusedAccessor']);
  assert(issues.classMembers['src/cats.service.ts']['CatsService.overloaded']);

  assert.deepEqual(counters, {
    ...baseCounters,
    classMembers: 4,
    processed: 4,
    total: 4,
  });
});

test('Do not report class members by default', async () => {
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.equal(counters.classMembers, 0);
});
