import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/nx');

test('Find dependencies with the Nx plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.devDependencies['package.json']['@nx/cypress']);
  assert(issues.devDependencies['package.json']['@nrwl/devkit']);
  assert(issues.devDependencies['package.json']['@nrwl/storybook']);
  assert(issues.devDependencies['package.json']['@nrwl/web']);
  assert(issues.devDependencies['package.json']['@nrwl/workspace']);
  assert(issues.devDependencies['package.json']['rimraf']);
  assert(issues.devDependencies['package.json']['karma']);

  assert(issues.unlisted['package.json']['nx']);
  assert(issues.unlisted['apps/b/project.json']['@js/cypress']);
  assert(issues.unlisted['libs/b/project.json']['nx']);
  assert(issues.unlisted['libs/b/project.json']['@nx/vitest']);
  assert(issues.unlisted['libs/b/project.json']['@nx/webpack']);
  assert(issues.unlisted['libs/b/project.json']['webpack-cli']);
  assert(issues.unlisted['libs/b/webpack.config.js']['@nx/webpack']);

  assert(issues.binaries['package.json']['nx']);
  assert(issues.binaries['libs/b/project.json']['webpack']);
  assert(issues.binaries['libs/b/project.json']['biome']);
  assert(issues.binaries['libs/b/project.json']['tsc']);
  assert(issues.binaries['libs/b/project.json']['tsx']);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 6,
    devDependencies: 7,
    unlisted: 7,
    processed: 26,
    total: 26,
  });
});

test('Find dependencies with the Nx plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert('libs/b/build.mts' in issues.files);
  assert('libs/b/generate.mjs' in issues.files);
  assert('libs/b/scripts/seed.mjs' in issues.files);
  assert('libs/b/scripts/check-seed.mjs' in issues.files);
  assert('libs/b/scripts/reset.mjs' in issues.files);
  assert('libs/b/scripts/seed-ci.mjs' in issues.files);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 6,
    processed: 14,
    total: 26,
  });
});

test('Find files of an Nx workspace below the root workspace', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/nx-nested') });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 1,
    processed: 1,
    total: 1,
  });
});
