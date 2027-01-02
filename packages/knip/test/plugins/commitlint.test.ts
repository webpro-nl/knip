import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/commitlint');

test('Find dependencies with the Commitizen plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(issues.files, {});

  assert(issues.unlisted['.commitlintrc.json']['@commitlint/config-conventional']);
  assert(issues.unlisted['.commitlintrc.json']['commitlint-plugin-tense']);
  assert(issues.unlisted['.commitlintrc.json']['conventional-changelog-atom']);

  assert(issues.unlisted['commitlint.config.js']['@commitlint/config-conventional']);
  assert(issues.unlisted['commitlint.config.js']['commitlint-plugin-tense']);
  assert(issues.unlisted['commitlint.config.js']['commitlint-config-lerna']);
  assert(issues.unlisted['commitlint.config.js']['@commitlint/format']);
  assert(issues.unlisted['commitlint.config.js']['@organization/commitlint-config']);
  assert(issues.unlisted['commitlint.config.js']['@organization/commitlint-plugin-scope']);

  assert(issues.unlisted['commitlint.base.js']['commitlint-plugin-function-rules']);
  assert(issues.unlisted['commitlint.base.js']['@organization/commitlint-plugin']);

  assert(issues.unlisted['package.json']['@commitlint/config-conventional']);
  assert(issues.unlisted['package.json']['commitlint-plugin-tense']);
  assert(issues.unlisted['package.json']['commitlint-config-angular']);
  assert(issues.unlisted['package.json']['@commitlint/config-angular']);

  assert(issues.unlisted['config/commitlint.shared.cjs']['@commitlint/config-lerna-scopes']);
  assert(issues.unlisted['config/commitlint.ci.cjs']['@commitlint/config-nx-scopes']);
  assert(issues.unlisted['config/commitlint.global.cjs']['@commitlint/config-pnpm-scopes']);

  assert.deepEqual(counters, {
    ...baseCounters,
    unlisted: 18,
    processed: 10,
    total: 10,
  });
});
