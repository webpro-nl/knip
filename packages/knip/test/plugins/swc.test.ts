import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { toDependency, toModule } from '../../src/util/input.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { resolveConfigInputs } from '../helpers/resolve-config-inputs.ts';

const cwd = resolve('fixtures/plugins/swc');

test('Resolve SWC plugins from the working directory', async () => {
  const { fromLoad } = await resolveConfigInputs('swc', cwd, join(cwd, 'config/esm.swcrc'));
  assert.deepEqual(fromLoad, [
    toDependency('@swc/helpers', { dir: cwd, production: true }),
    toDependency('@swc/plugin-emotion', { dir: cwd }),
    toModule('./plugins/swc_plugin_css_variable.wasm', { dir: cwd }),
  ]);
});

test('Find SWC plugins in .swcrc and configs passed via --config-file', async () => {
  const options = await createOptions({ cwd });
  const { counters, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 0,
    total: 0,
  });
});

test('Find @swc/helpers in an explicit SWC config (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 0,
    total: 0,
  });
});

test('Credit SWC dependencies declared by the app or the owner of its shared config', async () => {
  const cwd = resolve('fixtures/plugins/swc-workspace');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, baseCounters);
});

test('Credit @swc/helpers in the app using a shared SWC config (strict production)', async () => {
  const cwd = resolve('fixtures/plugins/swc-workspace');
  const options = await createOptions({ cwd, isStrict: true });
  const { counters } = await main(options);

  assert.deepEqual(counters, baseCounters);
});
