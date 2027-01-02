import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

test('Fix exports in files that start with a blank line or byte order mark', async () => {
  const cwd = await copyFixture('fixtures/fix-leading-whitespace');
  const options = await createOptions({ cwd, isFix: true });
  const { issues } = await main(options);

  assert(issues.exports['blank-line.mjs']['pear'].isFixed);
  assert(issues.exports['blank-line.mjs']['plum'].isFixed);
  assert(issues.exports['byte-order-mark.mjs']['leek'].isFixed);
  assert(issues.exports['byte-order-mark.mjs']['onion'].isFixed);

  assert.equal(
    await readFile(join(cwd, 'blank-line.mjs'), 'utf8'),
    `
export const apple = 1;
const pear = 2;
const plum = 3;

;
`
  );

  assert.equal(
    await readFile(join(cwd, 'byte-order-mark.mjs'), 'utf8'),
    `\uFEFFexport const carrot = 1;
const leek = 2;
const onion = 3;

;
`
  );
});
