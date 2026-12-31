import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/stryker');

test('Find dependencies with the Stryker plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.dependencies['package.json']['@stryker-mutator/core']);
  assert(issues.devDependencies['package.json']['jest']);
  assert(issues.devDependencies['package.json']['vitest']);
  assert(issues.unlisted['.stryker.conf.js']['@stryker-mutator/mocha-runner']);
  assert(issues.unlisted['.stryker.conf.js']['@stryker-mutator/typescript-checker']);
  assert(issues.unlisted['.stryker.conf.js']['@stryker-mutator/jasmine-framework']);
  assert(issues.unlisted['.stryker.conf.js']['@stryker-mutator/karma-runner']);
  assert(issues.unlisted['stryker.conf.cjs']['@stryker-mutator/mocha-runner']);
  assert(issues.unlisted['stryker.conf.cjs']['@stryker-mutator/typescript-checker']);
  assert(issues.unlisted['stryker.conf.cjs']['@stryker-mutator/jasmine-framework']);
  assert(issues.unlisted['stryker.conf.cjs']['@stryker-mutator/karma-runner']);
  assert(issues.unlisted['stryker.conf.json']['@stryker-mutator/karma-runner']);
  assert(issues.unlisted['stryker.conf.json']['@stryker-mutator/typescript-checker']);
  assert(issues.unlisted['stryker.conf.mjs']['@stryker-mutator/mocha-runner']);
  assert(issues.unlisted['stryker.conf.mjs']['@stryker-mutator/typescript-checker']);
  assert(issues.unlisted['stryker.conf.mjs']['@stryker-mutator/jasmine-framework']);
  assert(issues.unlisted['stryker.conf.mjs']['@stryker-mutator/karma-runner']);
  assert(issues.unlisted['stryker.custom.conf.ts']['@stryker-mutator/tap-runner']);
  assert(issues.unlisted['stryker.custom.conf.ts']['@stryker-mutator/typescript-checker']);
  assert(issues.unlisted['config/stryker.config.mjs']['@stryker-mutator/vitest-runner']);
  assert(issues.unlisted['config/stryker.jest.config.mjs']['@stryker-mutator/jest-runner']);
  assert(issues.binaries['package.json']['stryker']);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 1,
    dependencies: 1,
    devDependencies: 2,
    unlisted: 18,
    processed: 10,
    total: 10,
  });
});
