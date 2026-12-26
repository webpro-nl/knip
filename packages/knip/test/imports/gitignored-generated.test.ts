import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { deserialize } from 'node:v8';
import { main } from '../../src/index.ts';
import { join, relative } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/imports/gitignored-generated');

test('Follow imports in gitignored files and skip missing generated files across extension aliases', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.unresolved['index.ts']['./missing.js']);
  assert(issues.dependencies['package.json'].kleur);
  assert.deepEqual(Object.keys(issues.types['types.ts']), ['Color', 'Size']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    types: 2,
    unresolved: 1,
    processed: 2,
    total: 2,
  });
});

test('Keep gitignored files out of the file cache', async t => {
  const cacheLocation = mkdtempSync(join(tmpdir(), 'knip-cache-gitignored-'));
  t.after(() => rmSync(cacheLocation, { recursive: true, force: true }));
  await main(await createOptions({ cwd, args: { cache: true, 'cache-location': cacheLocation } }));

  const cacheName = readdirSync(cacheLocation).find(name => name.startsWith('root-graph'));
  assert(cacheName);
  const [, records] = deserialize(readFileSync(join(cacheLocation, cacheName)));
  const filePaths = Array.from(records.keys(), (filePath: string) => relative(cwd, filePath));
  assert.deepEqual(filePaths.sort(), ['index.ts', 'types.ts']);
});
