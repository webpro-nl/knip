import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

test('Keep exports that a suppressed re-export names', async () => {
  const cwd = await copyFixture('fixtures/fix-suppressions');
  const options = await createOptions({ cwd, isFix: true });
  const { issues, counters, suppressedCount } = await main(options);

  assert.equal(suppressedCount, 5);

  assert(issues.types['module.ts']['Unused'].isFixed);
  assert(issues.types['barrel.ts']['Hexagon'].isFixed);
  assert(!issues.exports['module.ts']['perimeter'].isFixed);
  assert(!issues.types['module.ts']['Circle'].isFixed);
  assert(!issues.types['module.ts']['Square'].isFixed);
  assert(!issues.types['module.ts']['Triangle'].isFixed);
  assert(!issues.types['barrel.ts']['Triangle'].isFixed);

  assert.equal(
    await readFile(join(cwd, 'module.ts'), 'utf8'),
    `export type Circle = { radius: number };

export type Square = { side: number };

export type Triangle = { base: number; height: number };

export type Hexagon = { side: number };

type Unused = { sides: number };

export const area = (side: number) => side * side;

export const perimeter = (side: number) => side * 4;
`
  );

  assert.equal(
    await readFile(join(cwd, 'barrel.ts'), 'utf8'),
    `export { area, perimeter } from './module.ts';
export type { Circle, Square as Box, Triangle,  } from './module.ts';
`
  );

  assert.deepEqual(counters, { ...baseCounters, exports: 1, types: 4, processed: 6, total: 6 });
});

test('Keep exports in a used namespace that a suppressed re-export names', async () => {
  const cwd = await copyFixture('fixtures/fix-suppressions');
  const options = await createOptions({ cwd, isFix: true, includedIssueTypes: ['nsExports', 'nsTypes'] });
  const { issues, suppressedCount } = await main(options);

  assert.equal(suppressedCount, 7);

  assert(!issues.nsExports['tools.ts']['toolbox.hammer'].isFixed);
  assert(!issues.nsTypes['tools.ts']['toolbox.Blade'].isFixed);

  assert.equal(
    await readFile(join(cwd, 'tools.ts'), 'utf8'),
    `export type Blade = { teeth: number };

export const hammer = () => 'bang';
`
  );
});
