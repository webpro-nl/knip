import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

test('Fix grouped catalog entries without removing catalog.entries', async () => {
  const cwd = await copyFixture('fixtures/dependencies/catalog-pnpm-grouped');
  const options = await createOptions({ cwd, isFix: true, fixTypes: ['catalog'] });
  const { issues } = await main(options);

  assert(issues.catalog['pnpm-workspace.yaml']['default.lodash'].isFixed);
  assert(issues.catalog['pnpm-workspace.yaml']['frontend.jquery'].isFixed);

  assert.equal(
    await readFile(join(cwd, 'pnpm-workspace.yaml'), 'utf8'),
    `packages:
  - 'packages/*'

catalog:
  unused: prune
  mode: strict
  defaultSaveTarget: default
  entries:
    react: ^18.0.0
    scheduler: ^0.23.0

catalogs:
  frontend:
    vue: ^3.0.0

overrides:
  unused: warn
  rules:
    react-dom>scheduler: 'catalog:'
    csstype: 'catalog:'
`
  );
});

test('Keep an empty grouped catalog after removing all entries', async () => {
  const cwd = await copyFixture('fixtures/dependencies/catalog-pnpm-grouped-unused');
  const options = await createOptions({ cwd, isFix: true, fixTypes: ['catalog'] });
  await main(options);

  const { counters } = await main(await createOptions({ cwd }));
  assert.deepEqual(counters, baseCounters);
  assert.equal(
    await readFile(join(cwd, 'pnpm-workspace.yaml'), 'utf8'),
    `catalog:
  unused: prune
  mode: strict
  defaultSaveTarget: default
  entries: # Default versions
    {}
`
  );
});
