import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import compiler from '../../src/plugins/prisma/compiler.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/compilers/prisma');

test('Built-in compiler for Prisma schema', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert('src/db.ts' in issues.files);
  assert(issues.dependencies['package.json']['@prisma/client']);
  assert(issues.devDependencies['package.json']['prisma-openapi']);

  // Known false positive: Prisma runs generator commands from its working directory, Knip resolves them from the schema directory.
  assert('prisma/generator.js' in issues.files);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    devDependencies: 1,
    files: 2,
    processed: 3,
    total: 3,
  });
});

test('Credit @prisma/client through the imported gitignored client in production', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  options.parsedConfig.entry = ['src/db.ts!'];
  const { counters } = await main(options);

  assert.deepEqual(counters, { ...baseCounters, files: 1, processed: 2, total: 2 });
});

test('Credit a declared @prisma/client for the prisma-client-js generator', () => {
  const schema = `generator node {
  provider = "prisma-client-js"
}`;
  assert.equal(compiler(schema, true), "import '@prisma/client';");
  assert.equal(compiler(schema, false), '');
});
