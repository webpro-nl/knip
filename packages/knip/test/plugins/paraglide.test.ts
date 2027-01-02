import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import paraglide from '../../src/plugins/paraglide/index.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { createPluginOptions } from '../helpers/plugin-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/paraglide');

test('Find the Paraglide config and local modules', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.devDependencies['package.json']), ['@inlang/plugin-m-function-matcher']);
  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 1,
    processed: 2,
    total: 2,
  });
});

test('Skip remote inlang modules during path resolution', async () => {
  const options = createPluginOptions('paraglide', cwd, join(cwd, 'project.inlang/settings.json'));
  const modules = ['https://cdn.jsdelivr.net/npm/@inlang/plugin-message-format@4.5.0/dist/index.js'];
  const { resolveConfig } = paraglide;
  assert(resolveConfig);

  assert.deepEqual(await resolveConfig({ modules }, options), await resolveConfig({}, options));
});
