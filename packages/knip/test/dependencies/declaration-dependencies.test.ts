import assert from 'node:assert/strict';
import test from 'node:test';
import { ConfigurationChief } from '../../src/ConfigurationChief.ts';
import { main } from '../../src/index.ts';
import { createPublishedTypeDependencyAnalyzer } from '../../src/typescript/get-published-type-dependencies.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/dependencies/declaration-dependencies');

test('Read exact export targets together when collecting declaration dependencies', async () => {
  const [workspace] = await new ConfigurationChief(await createOptions({ cwd })).getWorkspaces();
  let scans = 0;
  const exports = new Proxy(
    { './public': './dist/features/public.js', './private': './dist/features/private.js' },
    {
      ownKeys(target) {
        scans++;
        return Reflect.ownKeys(target);
      },
    }
  );
  const deps = createPublishedTypeDependencyAnalyzer()(workspace, { exports });
  assert.deepEqual(deps.map(dep => dep.packageName).sort(), ['pattern-public', 'private-pattern']);
  assert.ok(scans <= 2, `exports enumerated ${scans} times`);
});

test('Use the published declaration graph for dependency placement', async () => {
  const strictOptions = await createOptions({ cwd, isProduction: true, isStrict: true });
  const { issues, counters } = await main(strictOptions);

  assert.deepEqual(Object.keys(issues.dependencies['package.json']), ['unused-production']);
  assert(issues.unlisted['dist/index.d.ts']['misplaced-public']);
  assert(issues.unlisted['dist/index.d.ts']['missing-public']);
  assert(issues.unlisted['dist/index.d.ts']['@types/legacy']);
  assert(issues.unlisted['dist/index.d.ts']['@types/manifest-only']);
  assert(issues.unlisted['dist/index.d.ts']['virtual-public']);
  assert(issues.unlisted['dist/reference.d.ts']?.yaml);
  assert(!issues.unlisted['dist/features/private.d.ts']?.['private-pattern']);
  assert(!issues.unlisted['src/index.ts']?.['private-source']);
  assert.deepEqual(Object.keys(issues.files), ['dist/features/private.d.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    files: 1,
    unlisted: 6,
    processed: 6,
    total: 6,
  });

  const productionOptions = await createOptions({ cwd, isProduction: true });
  const production = await main(productionOptions);

  assert.deepEqual(Object.keys(production.issues.dependencies['package.json']), ['unused-production']);
  assert.deepEqual(Object.keys(production.issues.unlisted['dist/index.d.ts']), ['missing-public']);
  assert.deepEqual(production.issues.devDependencies, {});

  const strict = await main(await createOptions({ cwd, isStrict: true }));
  assert(strict.issues.unlisted['dist/index.d.ts']['misplaced-public']);
  assert(strict.issues.unlisted['dist/index.d.ts']['missing-public']);
  assert(strict.issues.unlisted['dist/index.d.ts']['@types/legacy']);
  assert(strict.issues.unlisted['dist/index.d.ts']['@types/manifest-only']);
  assert(strict.issues.unlisted['dist/index.d.ts']['virtual-public']);
  assert(!strict.issues.unlisted['dist/features/private.d.ts']?.['private-pattern']);

  const defaults = await main(await createOptions({ cwd }));
  assert.deepEqual(Object.keys(defaults.issues.unlisted['dist/index.d.ts']), ['missing-public']);
});

test('Treat imports in private declarations as type-only in strict mode', async () => {
  const cwd = resolve('fixtures/dependencies/declaration-dependencies-private');
  const { issues, counters } = await main(await createOptions({ cwd, isProduction: true, isStrict: true }));

  assert(issues.dependencies['package.json']?.yaml);
  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    processed: 2,
    total: 2,
  });
});

test('Skip published declaration analysis for publishConfig.directory', async () => {
  const cwd = resolve('fixtures/dependencies/declaration-publish-directory');
  const { issues } = await main(
    await createOptions({
      cwd,
      isProduction: true,
      isStrict: true,
      includedIssueTypes: ['unlisted'],
    })
  );

  assert.deepEqual(issues.unlisted, {});
});

test('Resolve published declarations without author tsconfig paths', async () => {
  const cwd = resolve('fixtures/dependencies/declaration-tsconfig-paths');
  const { issues } = await main(
    await createOptions({
      cwd,
      isStrict: true,
      includedIssueTypes: ['dependencies', 'unlisted'],
    })
  );

  assert.deepEqual(issues.dependencies, {});
  assert.deepEqual(Object.keys(issues.unlisted['dist/index.d.ts']), ['@types/untyped-lib']);
});

test('Only analyze declarations selected by the published type surface', async () => {
  const cwd = resolve('fixtures/dependencies/declaration-entry-selection');
  const { issues } = await main(
    await createOptions({
      cwd,
      isProduction: true,
      isStrict: true,
      includedIssueTypes: ['dependencies', 'unlisted'],
    })
  );

  assert.deepEqual(issues.dependencies, {});
  assert.deepEqual(issues.unlisted, {});
});
