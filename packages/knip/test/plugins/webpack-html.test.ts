import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/webpack-html');

test('Find entries from webpack HTML entry files', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  // Known false positive: webpack bundles the `modulepreload` link to `site/preloaded.js`.
  // Known false negative: webpack leaves the tag after `webpackIgnore` alone and does not bundle `site/ignored.js`.
  assert.deepEqual(Object.keys(issues.files).sort(), ['site/preloaded.js', 'site/unused.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 9,
    total: 9,
  });
});
