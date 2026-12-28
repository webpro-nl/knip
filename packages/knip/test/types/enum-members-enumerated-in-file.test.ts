import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/types/enum-members-enumerated-in-file');

test('Consider enum members used when the enum is read whole in its own file', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.enumMembers).sort(), ['shape.ts', 'size.ts']);
  assert.deepEqual(Object.keys(issues.enumMembers['shape.ts']).sort(), ['Shape.Square', 'Shape.Triangle']);
  assert.deepEqual(Object.keys(issues.enumMembers['size.ts']), ['Size.Medium']);

  assert.deepEqual(counters, {
    ...baseCounters,
    enumMembers: 3,
    processed: 7,
    total: 7,
  });
});
