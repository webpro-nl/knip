import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import svgr from '../../src/plugins/svgr/index.ts';
import { toDependency, toEntryPath } from '../../src/util/input.ts';
import { createManifest } from '../../src/util/package-json.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { createPluginOptions } from '../helpers/plugin-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/svgr');

test('Find SVGR plugins in default configs and the last active --config-file passed to npx @svgr/cli', async () => {
  const options = await createOptions({ cwd });
  const { counters, issues, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(Object.keys(issues.files).sort(), ['svgr.disabled.cjs', 'svgr.overridden.cjs']);
  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 6,
    total: 6,
  });
});

test('Load custom JS and extensionless YAML and JSON configs without a local @svgr/cli dependency', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/svgr-npx') });
  const { counters, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(counters, { ...baseCounters, processed: 1, total: 1 });
});

test('Credit SVGR plugins declared by the app, the shared config owner and the root', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/svgr-workspace') });
  const { counters } = await main(options);

  assert.deepEqual(counters, { ...baseCounters, processed: 1, total: 1 });
});

test('Only resolve non-empty plugin names from SVGR plugin arrays', async () => {
  const options = createPluginOptions('svgr', cwd, join(cwd, '.svgrrc'));
  const { resolveConfig } = svgr;
  assert(resolveConfig);
  assert.deepEqual(await resolveConfig(null, options), []);
  assert.deepEqual(await resolveConfig({ plugins: 'invalid' }, options), []);
  assert.deepEqual(await resolveConfig({ plugins: ['', () => {}] }, options), []);
});

test('Read plugin names from extensionless SVGR configs and ignore invalid content', async () => {
  const options = createPluginOptions('svgr', cwd, join(cwd, 'conf/custom'));
  const { resolveConfig } = svgr;
  assert(resolveConfig);
  assert.deepEqual(await resolveConfig('plugins: [', options), []);
  assert.deepEqual(await resolveConfig('', options), []);
  assert.deepEqual(await resolveConfig('scalar', options), []);
  assert.deepEqual(await resolveConfig('plugins: ["@svgr/plugin-jsx"]', options), [
    toDependency('@svgr/plugin-jsx', { dir: cwd, alsoReferenceOwner: true }),
  ]);
});

test('Ignore boolean and empty values in repeated SVGR file arguments', () => {
  const resolveInputs = svgr.args?.resolveInputs;
  assert(resolveInputs);
  const parsed = { _: [], 'config-file': ['icons.cjs', true], template: [true, '', 'icon.js'], 'index-template': true };
  const options = { cwd, args: [], manifest: createManifest({}) };
  assert.deepEqual(resolveInputs(parsed, options), [toEntryPath('icon.js', { dir: cwd })]);
  assert.deepEqual(resolveInputs({ _: [], 'config-file': ['icons.cjs', ''] }, options), []);
});
