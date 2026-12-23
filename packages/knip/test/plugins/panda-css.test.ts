import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { toDependency, toEntryPath } from '../../src/util/input.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { resolveConfigInputs } from '../helpers/resolve-config-inputs.ts';

const cwd = resolve('fixtures/plugins/panda-css');
const workspaceCwd = resolve('fixtures/plugins/panda-css-workspace');

test('Find dependencies with the Panda CSS plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.unlisted['panda.config.ts']['@pandacss/preset-panda']);
  assert(issues.unlisted['panda.config.ts']['@park-ui/panda-preset']);

  assert.deepEqual(counters, {
    ...baseCounters,
    unlisted: 2,
    processed: 2,
    total: 2,
  });
});

test('Find design system dependencies across Panda CSS workspaces', async () => {
  const options = await createOptions({ cwd: workspaceCwd });
  const { issues, counters, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert(issues.dependencies['apps/web/package.json'].lodash);
  assert(!issues.dependencies['apps/web/package.json']['@panda-css/ui']);
  assert(issues.unlisted['apps/unlisted/panda.config.ts']['@panda-css/ui']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    unlisted: 1,
    processed: 4,
    total: 4,
  });
});

test('Resolve a local Panda CSS design system from the working directory', async () => {
  const cwd = join(workspaceCwd, 'apps/web');
  const { fromLoad } = await resolveConfigInputs('panda-css', cwd, join(cwd, 'config/panda.local.config.ts'));

  assert.deepEqual(fromLoad, [
    toEntryPath('../../packages/ui/dist/panda/lib.json', { dir: cwd }),
    toDependency('postcss'),
  ]);
});
