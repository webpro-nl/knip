import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/tauri');

test('Find dependencies with the tauri plugin', async () => {
  const options = await createOptions({ cwd });
  const { counters, issues } = await main(options);

  // The config file selected by `tauri build --config` in package.json scripts is read like tauri.conf.json:
  assert(!('src-tauri/tauri.staging.conf.json' in issues.files));
  assert(!('ui/stamp.js' in issues.files));

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 3,
    total: 3,
  });
});

test('Find dependencies with the tauri plugin (Tauri.toml)', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/tauri2') });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 0,
    total: 0,
  });
});
