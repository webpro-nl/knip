import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/github-actions');

test('Find dependencies and literal action entries with the GitHub Actions plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['.github/actions/node-b/v/prepare.js']);

  assert(!issues.unresolved['tools/dist/pre.js']);
  assert(!issues.unresolved['tools/deploy/build/post.js']);
  assert(issues.unresolved['.github/workflows/test.yml']['esbuild-register']);

  // Let's start out conservatively
  // assert(issues.unresolved['.github/workflows/test.yml']['./script.js']);
  assert(issues.unresolved['.github/actions/composite/action.yml']['esbuild-register']);

  assert(issues.binaries['.github/actions/composite/action.yml']['eslint']);

  assert(issues.binaries['.github/workflows/test.yml']['changeset']);
  assert(issues.binaries['.github/workflows/test.yml']['eslint']);
  assert(issues.binaries['.github/workflows/test.yml']['knip']);
  assert(!issues.binaries['.github/workflows/test.yml']['MIT']);
  assert(!issues.binaries['.github/workflows/test.yml']['Apache-2.0']);
  assert(issues.binaries['.github/workflows/test.yml']['nyc']);
  assert(issues.binaries['.github/workflows/test.yml']['playwright']);
  assert(issues.binaries['.github/workflows/test.yml']['release-it']);
  assert(issues.binaries['.github/workflows/test.yml']['wait-on']);

  // A composite action's own script, referenced via `$GITHUB_ACTION_PATH`, is
  // resolved relative to the action directory (not reported as unused).
  assert(!('.github/actions/composite/helper.mjs' in issues.files));

  // A `working-directory` nested under the `actions/checkout` `path` is
  // resolved relative to that path (not from the parent of the repository).
  assert(!('scripts/from-nested-working-dir-with-path.js' in issues.files));

  // Steps inside a `parallel` block are read like any other step.
  assert(issues.binaries['.github/workflows/parallel.yml']['stylelint']);
  assert(!('scripts/from-parallel-step.js' in issues.files));

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 9,
    unresolved: 2,
    files: 1,
    processed: 18,
    total: 18,
  });
});

test('Find dependencies with the GitHub Actions plugin when cwd has a trailing slash', async () => {
  const options = await createOptions({ cwd: `${cwd}/` });
  const { issues, counters } = await main(options);

  assert(issues.binaries['.github/workflows/test.yml']?.eslint);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 9,
    unresolved: 2,
    files: 1,
    processed: 18,
    total: 18,
  });
});
