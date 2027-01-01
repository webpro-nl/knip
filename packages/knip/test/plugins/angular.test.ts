import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/angular');

test('Find dependencies and literal script entries with the Angular plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.unlisted['angular.json']['@angular-devkit/build-angular']);
  assert(issues.unresolved['tsconfig.spec.json']['jasmine']);
  assert(issues.devDependencies['package.json']['karma']);
  assert.deepEqual(issues.dependencies, {});
  assert('src/app/unused.scss' in issues.files);
  assert('src/app/other.component.scss' in issues.files);
  assert(issues.files['src/v/bootstrap.js']);
  assert(!issues.files['src/[variant]/bootstrap.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 1,
    files: 3,
    unlisted: 1,
    unresolved: 1,
    processed: 17,
    total: 17,
  });
});

test('Find dependencies copied by assets with the Angular plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues } = await main(options);

  assert(!issues.dependencies['package.json']?.['@fortawesome/fontawesome-free']);
  assert(!issues.dependencies['package.json']?.['monaco-editor']);
});

test('Find runner configs of the unit-test builder with the Angular plugin', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/angular-unit-test') });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.devDependencies['package.json']), ['@angular/cli', 'karma', 'vitest']);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 3,
    processed: 6,
    total: 6,
  });
});
