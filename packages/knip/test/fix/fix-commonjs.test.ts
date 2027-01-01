import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

test('Fix CommonJS exports and keep members read from a require() binding', async () => {
  const cwd = await copyFixture('fixtures/language/commonjs');
  const options = await createOptions({ cwd, isFix: true });
  await main(options);

  assert.equal(
    await readFile(join(cwd, 'lib/assigned.js'), 'utf8'),
    `exports.isString = obj => typeof obj === 'string';


`
  );

  assert.equal(
    await readFile(join(cwd, 'lib/shorthand.js'), 'utf8'),
    `function normalizeUrl(rootURL) {
  return rootURL.endsWith('/') ? rootURL : \`\${rootURL}/\`;
}

function convertObjectToString(env) {
  return JSON.stringify(env);
}

module.exports = { normalizeUrl,  };
`
  );

  assert.equal(
    await readFile(join(cwd, 'lib/mixed.js'), 'utf8'),
    `const EMPTY_TREE = {};

module.exports = function mergeTrees(inputTrees) {
  return inputTrees.length === 0 ? EMPTY_TREE : inputTrees;
};

module.exports.isEmptyTree = tree => tree === EMPTY_TREE;

`
  );

  assert.equal(
    await readFile(join(cwd, 'lib/late.js'), 'utf8'),
    `exports.clearAllModuleContexts = () => {};
exports.getModuleContext = () => {};
`
  );

  assert.equal(
    await readFile(join(cwd, 'lib/default-members.cjs'), 'utf8'),
    `exports.isString = obj => typeof obj === 'string';
exports.createMap = () => Object.create(null);

`
  );

  assert.equal(
    await readFile(join(cwd, 'lib/passed-spread.js'), 'utf8'),
    `exports.bdd = () => {};
exports.tdd = () => {};
`
  );

  assert.equal(await readFile(join(cwd, 'lib/bare.js'), 'utf8'), '\n');
});
