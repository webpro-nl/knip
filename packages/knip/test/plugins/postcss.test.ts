import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import postcss from '../../src/plugins/postcss/index.ts';
import type { PluginOptions } from '../../src/types/config.ts';
import { createManifest } from '../../src/util/package-json.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/postcss');

test('Find dependencies with the PostCSS plugin (postcss.config.js function)', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.unlisted['package.json']['autoprefixer']);
  assert(issues.unlisted['postcss.config.js']['autoprefixer']);

  assert.deepEqual(counters, {
    ...baseCounters,
    unlisted: 2,
    processed: 2,
    total: 2,
  });
});

const pluginOptions = {
  cwd,
  manifest: createManifest({}),
  configFilePath: resolve('fixtures/plugins/postcss/postcss.config.js'),
} as PluginOptions;

test('Ignore plugins of an async PostCSS config function', async () => {
  const resolveConfig = postcss.resolveConfig;
  assert(resolveConfig);
  const inputs = await resolveConfig(async () => ({ plugins: { autoprefixer: {} } }), pluginOptions);
  assert.deepEqual(inputs, []);
});

test('Ignore a rejecting async PostCSS config function', async () => {
  const resolveConfig = postcss.resolveConfig;
  assert(resolveConfig);
  const inputs = await resolveConfig(() => Promise.reject(new Error('x')), pluginOptions);
  assert.deepEqual(inputs, []);
  await new Promise(resolve => setImmediate(resolve));
});
