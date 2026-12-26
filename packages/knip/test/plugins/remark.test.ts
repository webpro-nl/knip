import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import remark from '../../src/plugins/remark/index.ts';
import { toDependency, toModule } from '../../src/util/input.ts';
import { createManifest } from '../../src/util/package-json.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { createPluginOptions } from '../helpers/plugin-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/remark');
const pluginOptions = createPluginOptions('remark', cwd, join(cwd, 'package.json'));
const dependencyOptions = { dir: cwd, alsoReferenceOwner: true };

test('Prefer prefixed Remark plugins across manifests', async () => {
  assert(remark.resolveConfig);
  const manifest = createManifest({ devDependencies: { remark: '*', 'remark-remark': '*' } });
  const getManifest = () => createManifest({ devDependencies: { remark: '*' } });
  const inputs = await remark.resolveConfig({ plugins: ['remark'] }, { ...pluginOptions, manifest, getManifest });
  assert.deepEqual(inputs, [toDependency('remark-remark', dependencyOptions)]);
});

test('Ignore invalid Remark plugin lists', async () => {
  assert(remark.resolveConfig);
  assert.deepEqual(await remark.resolveConfig(null, pluginOptions), []);
  assert.deepEqual(await remark.resolveConfig({ plugins: 'gfm' }, pluginOptions), []);
});

test('Ignore empty Remark plugin names', async () => {
  assert(remark.resolveConfig);
  assert.deepEqual(await remark.resolveConfig({ plugins: { '': false } }, pluginOptions), []);
  assert.deepEqual(await remark.resolveConfig({ plugins: ['', ['', false]] }, pluginOptions), []);
});

test('Only mark disabled external Remark plugins as optional', async () => {
  assert(remark.resolveConfig);
  const expected = [
    toDependency('remark-gfm', { ...dependencyOptions, optional: true }),
    toDependency('remark-toc', dependencyOptions),
    toModule('./local.mjs'),
  ];
  const list = {
    plugins: [
      ['gfm', false],
      ['toc', null],
      ['./local.mjs', false],
    ],
  };
  const map = { plugins: { gfm: false, toc: null, './local.mjs': false } };
  assert.deepEqual(await remark.resolveConfig(list, pluginOptions), expected);
  assert.deepEqual(await remark.resolveConfig(map, pluginOptions), expected);
});

test('Find dependencies with the Remark plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.devDependencies['package.json']['remark-cli']);
  assert(issues.unlisted['package.json']['remark-preset-webpro']);
  assert(issues.binaries['package.json']['remark']);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 1,
    devDependencies: 1,
    unlisted: 1,
    processed: 0,
    total: 0,
  });
});

test('Find Remark plugins and reporters from --rc-path, -r and --report in a workspace', async () => {
  const cwd = resolve('fixtures/plugins/remark-workspace');
  const options = await createOptions({ cwd });
  const { counters, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 5,
    total: 5,
  });
});
