import assert from 'node:assert/strict';
import test from 'node:test';
import { ConfigurationChief } from '../../src/ConfigurationChief.ts';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/workspaces/nested');

const expectedConfigurationHints = [
  { type: 'ignoreDependencies', identifier: 'ignored-dep-global', workspaceName: '.' },
  { type: 'ignoreDependencies', identifier: 'unused-ignored-dep-global', workspaceName: '.' },
  { type: 'ignoreBinaries', identifier: 'unused-ignored-bin-global', workspaceName: '.' },
  { type: 'ignoreDependencies', identifier: 'unused-ignored-dep-L-3', workspaceName: 'L-1-1/L-1-2/L-1-3' },
  { type: 'ignoreBinaries', identifier: 'unused-ignored-bin-L-2', workspaceName: 'L-1-1/L-1-2' },
  { type: 'ignoreWorkspaces', identifier: 'unused-ignored-workspace' },
];

test('Find unused dependencies in nested workspaces with default config in production mode (default)', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters, configurationHints } = await main(options);

  assert(issues.dependencies['L-1-1/L-1-2/L-1-3/package.json']['package-1-3-dev']);
  assert(issues.devDependencies['L-1-1/package.json']['package-1-1-dev']);
  assert(issues.devDependencies['L-1-1/L-1-2/package.json']['package-1-2-dev']);
  assert(issues.unlisted['L-1-1/L-1-2/index.ts']['ignored-dep-L-3']);
  assert(issues.binaries['L-1-1/L-1-2/L-1-3/package.json']['ignored-bin-L-2']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    devDependencies: 2,
    unlisted: 1,
    binaries: 1,
    processed: 3,
    total: 3,
  });

  assert.deepEqual(configurationHints, expectedConfigurationHints);
});

test('Find unused dependencies in nested workspaces with default config in production mode (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert(issues.dependencies['L-1-1/L-1-2/L-1-3/package.json']['package-1-3-dev']);
  assert(issues.unlisted['L-1-1/L-1-2/index.ts']['ignored-dep-L-3']);
  assert(issues.binaries['L-1-1/L-1-2/L-1-3/package.json']['ignored-bin-L-2']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    unlisted: 1,
    binaries: 1,
    processed: 3,
    total: 3,
  });
});

test('Find unused dependencies in nested workspaces with default config in production mode (strict)', async () => {
  const options = await createOptions({ cwd, isStrict: true });
  const { issues, counters } = await main(options);

  assert(issues.dependencies['L-1-1/L-1-2/L-1-3/package.json']['package-1-3-dev']);
  assert(issues.unlisted['L-1-1/L-1-2/L-1-3/index.ts']['package-1-2']);
  assert(issues.unlisted['L-1-1/L-1-2/index.ts']['ignored-dep-L-3']);
  assert(issues.binaries['L-1-1/L-1-2/L-1-3/package.json']['ignored-bin-L-2']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    unlisted: 2,
    binaries: 1,
    processed: 3,
    total: 3,
  });
});

test('Find nearest workspace by file path', async () => {
  const chief = new ConfigurationChief(await createOptions({ cwd }));
  await chief.getWorkspaces();
  const find = (filePath: string) => chief.findWorkspaceByFilePath(filePath)?.name;

  assert.equal(find(`${cwd}/index.ts`), '.');
  assert.equal(find(`${cwd}/L-1-1/index.ts`), 'L-1-1');
  assert.equal(find(`${cwd}/L-1-1/src/dir/index.ts`), 'L-1-1');
  assert.equal(find(`${cwd}/L-1-1/L-1-2/L-1-3/index.ts`), 'L-1-1/L-1-2/L-1-3');
  assert.equal(find(`${cwd}/L-1-1/L-1-2/`), 'L-1-1/L-1-2');
  assert.equal(find(`${cwd}/L-1-1-sibling/index.ts`), '.');
  assert.equal(find(`${cwd}-sibling/index.ts`), undefined);
});

test('Stop at an unselected nested workspace', async () => {
  const chief = new ConfigurationChief(await createOptions({ cwd, workspace: 'L-1-1' }));
  await chief.getWorkspaces();
  assert.equal(chief.findWorkspaceByFilePath(`${cwd}/L-1-1/L-1-2/index.ts`), undefined);
});
