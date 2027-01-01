import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join, resolveCwd } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const target = resolve('fixtures/namespaces/namespace-enumerated');

test('Follow imports when the project folder is reached through a symlink', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'knip-symlinked-cwd-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cwd = join(dir, 'link');
  await symlink(target, cwd, 'junction');

  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});

test('Move absolute config and trace file paths to the real project folder', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'knip-symlinked-cwd-args-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const fixture = resolve('fixtures/namespaces/ts-namespace-dynamic-import');
  const cwd = join(dir, 'link');
  await symlink(fixture, cwd, 'junction');

  const args = { config: join(cwd, 'knip.json'), 'trace-file': join(cwd, 'index.ts') };
  const options = await createOptions({ cwd, args });

  const real = resolveCwd(realpathSync(fixture));
  assert.equal(options.configFilePath, join(real, 'knip.json'));
  assert.equal(options.traceFile, join(real, 'index.ts'));

  const config = join(fixture, 'knip.json');
  const { configFilePath } = await createOptions({ cwd, args: { config } });
  assert.equal(configFilePath, config);
});
