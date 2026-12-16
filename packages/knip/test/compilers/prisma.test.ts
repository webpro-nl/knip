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

  assert(issues.devDependencies['package.json']['prisma-openapi']);

  // Known false positive: Prisma runs generator commands from its working directory, Knip resolves them from the schema directory.
  assert('prisma/generator.js' in issues.files);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 1,
    files: 1,
    processed: 2,
    total: 2,
  });
});

for (const provider of ['prisma-client', 'prisma-client-js']) {
  test(`Credit a declared @prisma/client for the ${provider} generator`, () => {
    const schema = `generator node {
  provider = "${provider}"
}`;
    assert.equal(compiler(schema, true), "import '@prisma/client';");
    assert.equal(compiler(schema, false), '');
  });
}
