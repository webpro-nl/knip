import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/graphql-codegen');
const scriptConfigCwd = resolve('fixtures/plugins/graphql-codegen-script-config');

test('Find dependencies and literal outputs with the graphql-codegen plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['src/l/generated.ts']);

  assert(issues.unlisted['codegen.ts']['@graphql-codegen/near-operation-file-preset']);
  assert(issues.unlisted['codegen.ts']['@graphql-codegen/schema-ast']);
  assert(issues.unlisted['codegen.ts']['@graphql-codegen/introspection']);
  assert(issues.unlisted['codegen.ts']['@graphql-codegen/typescript']);
  assert(issues.unlisted['codegen.ts']['@graphql-codegen/typescript-operations']);
  assert(issues.unlisted['codegen.ts']['@graphql-codegen/typescript-urql']);
  assert(issues.unlisted['codegen.ts']['@graphql-codegen/graphql-modules-preset']);
  assert(issues.unlisted['codegen.ts']['graphql-codegen-typescript-validation-schema']);
  assert(issues.unlisted['codegen.ts']['graphql-codegen-apollo-next-ssr']);

  assert(issues.unlisted['codegen.yaml']['@graphql-codegen/add']);
  assert(issues.unlisted['codegen.yaml']['@graphql-codegen/typescript']);
  assert(issues.unlisted['codegen.yaml']['@graphql-codegen/typescript-operations']);
  assert(issues.unlisted['codegen.yaml']['@graphql-codegen/typed-document-node']);
  assert(issues.unlisted['codegen.yaml']['@graphql-codegen/typescript-resolvers']);

  assert(issues.unlisted['package.json']['@graphql-codegen/client-preset']);

  assert.deepEqual(Object.keys(issues.devDependencies['package.json']), ['graphql-codegen-typescript-msw']);

  assert(issues.binaries['codegen.ts']['eslint']);
  assert(issues.binaries['codegen.ts']['prettier']);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 2,
    devDependencies: 1,
    unlisted: 15,
    files: 1,
    processed: 4,
    total: 4,
  });
});

test('Find dependencies from a graphql-codegen script config', async () => {
  const options = await createOptions({ cwd: scriptConfigCwd });
  const { issues, counters } = await main(options);

  assert(!issues.files['src/codegen.ts']);
  assert(!issues.files['src/codegen-helpers.ts']);
  assert(!issues.files['scripts/format.js']);
  assert(!issues.dependencies['package.json']?.['@graphql-codegen/typescript']);
  assert(!issues.dependencies['package.json']?.['@graphql-codegen/typescript-operations']);
  assert(!issues.dependencies['package.json']?.['@graphql-codegen/typescript-graphql-request']);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 3,
    total: 3,
  });
});
