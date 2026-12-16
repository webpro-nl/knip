import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/vite-html-compiler');

test('Find entries from Vite index.html with a configured html compiler', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  // The configured compiler replaces the built-in one: it reads `data-href` and returns root-absolute URLs as
  // written, and it misses the unquoted link.
  assert.deepEqual(Object.keys(issues.files), ['app/styles/unquoted.scss']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 7,
    total: 7,
  });
});
