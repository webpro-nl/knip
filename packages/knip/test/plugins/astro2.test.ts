import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/astro2');

test('Astro plugin picks up vite.resolve.alias, a JavaScript content config and the live config', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.equal('src/lib/database-local.ts' in issues.files, false);
  assert.equal('src/lib/auth-local.ts' in issues.files, false);
  assert.equal('src/lib/mailer-local.ts' in issues.files, false);
  assert.equal('src/content.config.mjs' in issues.files, false);
  assert.equal('src/live.config.ts' in issues.files, false);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 7,
    total: 7,
  });
});

test('Astro plugin finds the live config in production mode', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 5,
    total: 5,
  });
});
