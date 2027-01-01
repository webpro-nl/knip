import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/types/enum-members-argument');

test('Consider enum members used when the enum is passed as an argument', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.enumMembers['enums.ts']).sort(), ['Color.Green', 'Shape.Square']);
  assert.deepEqual(Object.keys(issues.enumMembers['level.ts']), ['Size.Large']);
  assert.deepEqual(Object.keys(issues.namespaceMembers['level.ts']), ['Unit.point']);

  assert.deepEqual(counters, {
    ...baseCounters,
    enumMembers: 3,
    namespaceMembers: 1,
    processed: 4,
    total: 4,
  });
});
