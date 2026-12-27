import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/pm2');
const cwdEcosystem = resolve('fixtures/plugins/pm2-ecosystem');
const cwdConfigArg = resolve('fixtures/plugins/pm2-config-arg');
const cwdScriptArg = resolve('fixtures/plugins/pm2-script-arg');

test('Find literal entry files with the pm2 plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(!('src/another.js' in issues.files));
  assert('src/unused.js' in issues.files);
  assert.deepEqual(Object.keys(issues.files).sort(), ['src/unused.js', 'src/v/worker.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 5,
    total: 5,
  });
});

test('Find entry files with the pm2 plugin from ecosystem config', async () => {
  const options = await createOptions({ cwd: cwdEcosystem });
  const { issues, counters } = await main(options);

  assert(!('src/another.js' in issues.files));
  assert(!('apps/worker/index.js' in issues.files));
  assert(!('src/server.js' in issues.files));
  assert(!('src/scheduler.js' in issues.files));
  assert.deepEqual(Object.keys(issues.files).sort(), ['dist/queue.js', 'src/unused.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 9,
    total: 9,
  });
});

test('Find entry files with the pm2 plugin from a config file in scripts', async () => {
  const options = await createOptions({ cwd: cwdConfigArg });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['src/unused.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 5,
    total: 5,
  });
});

test('Find entry files with the pm2 plugin from script files in scripts', async () => {
  const options = await createOptions({ cwd: cwdScriptArg });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['src/unused.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 7,
    total: 7,
  });
});
