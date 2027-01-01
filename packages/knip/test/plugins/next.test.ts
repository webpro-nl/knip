import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/next');

test('Find dependencies with the Next.js plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert('app/unused.ts' in issues.files);
  assert('app/icon10.tsx' in issues.files);
  assert('pages/unused.jsx' in issues.files);

  assert(issues.unlisted['next.config.js']['next-transpile-modules']);
  assert(issues.unlisted['pages/[[...route]].tsx']['react']);
  assert(issues.unlisted['pages/[[...route]].tsx']['react-helmet']);
  assert(issues.unlisted['pages/home.tsx']['react']);
  assert(issues.unlisted['app/layout.tsx']['react']);
  assert(issues.unlisted['app/home/page.tsx']['react']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    devDependencies: 0,
    unlisted: 6,
    processed: 18,
    total: 18,
  });
});
