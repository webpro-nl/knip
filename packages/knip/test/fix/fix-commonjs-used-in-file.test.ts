import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

test('Keep CommonJS exports used in the same file', async () => {
  const cwd = await copyFixture('fixtures/fix-commonjs-used-in-file');
  const options = await createOptions({ cwd, isFix: true });
  const { issues } = await main(options);

  const exports = issues.exports['values.js'];
  assert.deepEqual(Object.keys(exports).sort(), ['cached', 'format', 'lines', 'parse', 'quoted', 'unused']);
  assert(exports['unused'].isFixed);
  for (const name of ['cached', 'format', 'lines', 'parse', 'quoted']) assert(!exports[name].isFixed);

  assert.equal(
    await readFile(join(cwd, 'values.js'), 'utf8'),
    `exports.parse = value => value.trim();
exports.format = value => value;
module.exports.lines = value => value.split('\\n');
exports['quoted'] = value => value;
exports.cached = value => value;
exports.cached.store = new Map();

exports.read = value => [
  exports.parse(value),
  module.exports.format(value),
  exports.lines(value),
  exports['quoted'](value),
];
`
  );
});
