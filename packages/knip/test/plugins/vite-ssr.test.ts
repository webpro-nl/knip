import assert from 'node:assert/strict';
import test from 'node:test';
import { _getInputsFromScripts } from '../../src/binaries/index.ts';
import { main } from '../../src/index.ts';
import { toBinary, toEntryPath } from '../../src/util/input.ts';
import { createManifest } from '../../src/util/package-json.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/vite-ssr');

test('Resolve Vite build.ssr and --ssr CLI entries', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['entry-root.ts', 'src/orphan.ts']);
  assert.deepEqual(issues.exports, {});

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 9,
    total: 9,
  });
});

test('Keep Vite build.ssr and --ssr CLI entries in production mode', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['entry-root.ts', 'src/orphan.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 7,
    total: 7,
  });
});

test('Parse Vite --ssr CLI arguments when no vite config exists', () => {
  const configlessCwd = join(cwd, 'src');
  const manifest = createManifest({ devDependencies: { vite: '*' } });
  const options = {
    rootCwd: configlessCwd,
    cwd: configlessCwd,
    manifest,
    rootManifest: manifest,
    getManifest: () => undefined,
    containingFilePath: join(configlessCwd, 'package.json'),
  };

  assert.deepEqual(_getInputsFromScripts('vite build --ssr entry-cli.ts', options), [
    toBinary('vite'),
    toEntryPath(join(configlessCwd, 'entry-cli.ts'), { production: true }),
  ]);
  assert.deepEqual(_getInputsFromScripts('vite build --ssr=entry-cli.ts', options), [
    toBinary('vite'),
    toEntryPath(join(configlessCwd, 'entry-cli.ts'), { production: true }),
  ]);
  assert.deepEqual(_getInputsFromScripts('vite build --ssr', options), [toBinary('vite')]);
  assert.deepEqual(_getInputsFromScripts('vite build --ssr true', options), [toBinary('vite')]);
  assert.deepEqual(_getInputsFromScripts('vite --ssr entry-cli.ts', options), [toBinary('vite')]);
});
