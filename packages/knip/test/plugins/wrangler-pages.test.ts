import assert from 'node:assert/strict';
import test from 'node:test';
import { _getInputsFromScripts } from '../../src/binaries/index.ts';
import { main } from '../../src/index.ts';
import { toBinary, toEntry } from '../../src/util/input.ts';
import { createManifest } from '../../src/util/package-json.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/wrangler-pages');

test('Resolve Cloudflare Pages functions and _worker.js entries with the wrangler plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['orphan.ts']);
  assert.deepEqual(issues.exports, {});

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 8,
    total: 8,
  });
});

test('Keep Cloudflare Pages functions and _worker.js entries in production mode', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['orphan.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 8,
    total: 8,
  });
});

test('Parse wrangler pages CLI arguments', () => {
  const manifest = createManifest({ devDependencies: { wrangler: '*' } });
  const options = {
    rootCwd: cwd,
    cwd,
    manifest,
    rootManifest: manifest,
    getManifest: () => undefined,
    containingFilePath: join(cwd, 'package.json'),
  };

  assert.deepEqual(_getInputsFromScripts('wrangler pages deploy --commit-dirty out', options), [
    toBinary('wrangler'),
    toEntry('out/_worker.js{,/index.js}', { production: true, dir: cwd }),
  ]);
  assert.deepEqual(_getInputsFromScripts('wrangler --cwd site pages deploy out', options), [
    toBinary('wrangler'),
    toEntry('functions/**/*.{js,jsx,mjs,ts,tsx}', { production: true, dir: join(cwd, 'site') }),
    toEntry('out/_worker.js{,/index.js}', { production: true, dir: join(cwd, 'site') }),
  ]);
  assert.deepEqual(_getInputsFromScripts('wrangler pages deploy --cwd site --project-name app', options), [
    toBinary('wrangler'),
    toEntry('functions/**/*.{js,jsx,mjs,ts,tsx}', { production: true, dir: join(cwd, 'site') }),
  ]);
});
