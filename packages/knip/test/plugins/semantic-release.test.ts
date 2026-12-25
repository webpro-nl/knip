import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/semantic-release');

test('Find dependencies with the semantic-release plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.unlisted['.releaserc']['@semantic-release/changelog']);
  assert(issues.unlisted['.releaserc']['@semantic-release/git']);
  assert(issues.unlisted['.releaserc']['conventional-changelog-eslint']);

  assert(issues.unlisted['package.json']['@semantic-release/changelog']);
  assert(issues.unlisted['package.json']['@semantic-release/git']);

  assert(issues.unlisted['release.config.cjs']['semantic-release-config-gitmoji']);

  assert(issues.unlisted['release.herbs.cjs']['conventional-changelog-atom']);
  assert(issues.unlisted['release.herbs.cjs']['conventional-changelog-ember']);

  assert(issues.devDependencies['package.json']['conventional-changelog-gitmoji-config']);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 1,
    unlisted: 8,
    processed: 10,
    total: 10,
  });
});

test('Find files and binaries in @semantic-release/exec commands', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/semantic-release-exec') });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 5,
    total: 5,
  });
});
