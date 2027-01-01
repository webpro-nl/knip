import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/language/commonjs');

test('Support CommonJS-style imports and exports (w/o tsconfig.json)', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.exports['dir/exports.js']['unused']);
  assert(issues.exports['dir/mod1.js']['identifier2']);
  assert(issues.exports['dir/members.js']['unusedMember']);
  assert.deepEqual(Object.keys(issues.exports['lib/assigned.js']), ['slug', 'clamp']);
  assert.deepEqual(Object.keys(issues.exports['lib/shorthand.js']), ['convertObjectToString']);
  assert.deepEqual(Object.keys(issues.exports['lib/mixed.js']), ['overrideEmptyTree']);
  assert.deepEqual(Object.keys(issues.exports['lib/typed.ts']), ['warnForEdgeRuntime']);
  assert.deepEqual(Object.keys(issues.exports['lib/default-members.cjs']), ['noop']);
  assert(issues.exports['lib/default-object.mjs']['color']);
  assert(issues.exports['lib/aliased-named.mjs']['color']);
  for (const form of ['argument', 'value', 'arrow', 'return', 'element', 'property', 'spread', 'keys']) {
    assert(!(`lib/passed-${form}.js` in issues.exports));
  }
  assert(!('lib/typed-lazy.ts' in issues.exports));
  assert(!('lib/conditional.js' in issues.exports));
  assert(issues.exports['lib/bare.js']['sideEffect']);

  assert(issues.unlisted['index.js']['side-effects']);
  assert(issues.unlisted['index.js']['aliased-binding']);
  assert(issues.unlisted['index.js']['default-identifier']);
  assert(issues.unlisted['index.js']['named-object-binding']);
  assert(issues.unlisted['index.js']['no-substitution-tpl-literal']);
  assert(issues.unlisted['index.js']['string-literal-resolve']);
  assert(issues.unlisted['dir/mod.js']['string-literal']);
  assert(issues.unlisted['dir/mod.js']['another-unlisted']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 12,
    unlisted: 8,
    processed: 36,
    total: 36,
  });
});
