import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/sveltekit-monorepo');

test('Resolve SvelteKit ./$types in a monorepo despite an ancestor tsconfig (#1778)', async () => {
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 1,
    processed: 3,
    total: 3,
  });
});

test('Report unresolved ./$types when the selected tsconfig omits the SvelteKit workspace', async () => {
  const options = await createOptions({ cwd, args: { tsConfig: 'tsconfig.json' } });
  const { issues, counters } = await main(options);

  assert(issues.unresolved['apps/web/src/routes/(app)/+layout.server.ts']?.['./$types']);
  assert.deepEqual(counters, { ...baseCounters, devDependencies: 1, unresolved: 1, processed: 3, total: 3 });
});
