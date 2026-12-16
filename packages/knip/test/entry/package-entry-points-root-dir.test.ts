import assert from 'node:assert/strict';
import test from 'node:test';
import { GlobWalker } from 'globster';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/entry/package-entry-points-root-dir');

test('Resolve package entry points with tsconfig rootDir: "."', async t => {
  const options = await createOptions({ cwd });
  const glob = t.mock.method(GlobWalker.prototype, 'globSync');
  const { counters, issues, configurationHints } = await main(options);

  assert.deepEqual(issues.files, {});
  assert.deepEqual(configurationHints, []);
  const hintGlobs = glob.mock.calls.filter(
    ({ arguments: [patterns, options] }) => !options.gitignore && patterns[0]?.startsWith(cwd)
  );
  assert.equal(hintGlobs.length, 1);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});
