import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { toEntryPath } from '../../src/util/input.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { resolveConfigInputs } from '../helpers/resolve-config-inputs.ts';

const cwd = resolve('fixtures/plugins/docusaurus');

test('Find dependencies, literal script entries and client modules with the docusaurus plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['static/js/v/client.js']);

  assert(issues.unlisted['docusaurus.config.js']['@docusaurus/theme-search-algolia']);
  assert(issues.unlisted['docusaurus.config.js']['@docusaurus/plugin-content-blog']);
  assert(issues.unlisted['docusaurus.config.js']['docusaurus-plugin-sass']);

  assert.deepEqual(counters, {
    ...baseCounters,
    unlisted: 3,
    files: 1,
    processed: 30,
    total: 30,
  });
});

test('Find dependencies with the docusaurus plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert(!issues.dependencies['package.json']['@docusaurus/theme-mermaid']);
  assert(!issues.dependencies['package.json']['@docusaurus/theme-live-codeblock']);
  assert(!issues.dependencies['package.json']['@docusaurus/preset-classic']);
  assert(!issues.dependencies['package.json']['@easyops-cn/docusaurus-search-local']);
  assert(issues.dependencies['package.json']['@docusaurus/plugin-sitemap']);
  assert(issues.dependencies['package.json']['docusaurus-lunr-search']);
  assert.deepEqual(Object.keys(issues.unlisted['docusaurus.config.js']), ['@docusaurus/theme-search-algolia']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 8,
    unlisted: 1,
    files: 1,
    processed: 23,
    total: 23,
  });
});

test('Resolve paths in a custom Docusaurus config from the workspace without a matching script', async () => {
  const siteDir = join(cwd, 'website');
  const { fromLoad } = await resolveConfigInputs(
    'docusaurus',
    siteDir,
    join(siteDir, 'config/docusaurus.site.config.js')
  );
  assert.deepEqual(fromLoad?.slice(-2), [
    toEntryPath(join(siteDir, 'static/js/website.js'), { production: true }),
    toEntryPath(join(siteDir, 'src/clientModules/route.js'), { production: true }),
  ]);
});
