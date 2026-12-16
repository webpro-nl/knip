import assert from 'node:assert/strict';
import test from 'node:test';
import { isDeepStrictEqual } from 'node:util';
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
  const contexts: unknown[] = [];
  const inputs = await resolveConfig(async (ctx: unknown) => {
    contexts.push(ctx);
    return { plugins: { autoprefixer: {} } };
  }, pluginOptions);
  assert.deepEqual(inputs, []);
  assert(contexts.some(ctx => isDeepStrictEqual(ctx, { cwd, env: process.env.NODE_ENV })));
});

test('Report a rejected PostCSS config', async () => {
  const resolveConfig = postcss.resolveConfig;
  assert(resolveConfig);
  await assert.rejects(async () => resolveConfig(() => Promise.reject(new Error('config failed')), pluginOptions), {
    message: 'config failed',
  });
});
