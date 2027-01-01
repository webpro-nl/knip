import assert from 'node:assert/strict';
import test from 'node:test';
import { getStaticConfig } from '../../src/typescript/ast-helpers.ts';
import { _parseFile } from '../../src/typescript/ast-nodes.ts';

const read = (sourceText: string) =>
  getStaticConfig(
    _parseFile('cypress.config.ts', sourceText).program,
    { reporter: true, e2e: { specPattern: true, supportFile: true } },
    { module: 'cypress', name: 'defineConfig' }
  );

test('Read listed literal properties of an exported config object', () => {
  assert.deepEqual(
    read(`export default {
      reporter: 'junit',
      video: process.env.CI === 'true',
      e2e: { specPattern: ['e2e/**/*.cy.ts', \`smoke/*.cy.ts\`], supportFile: false, setupNodeEvents() {} },
    } satisfies Cypress.ConfigOptions;`),
    { reporter: 'junit', e2e: { specPattern: ['e2e/**/*.cy.ts', 'smoke/*.cy.ts'], supportFile: false } }
  );
  assert.deepEqual(read('export default { e2e: {} };'), { e2e: {} });
  assert.deepEqual(read('module.exports = { "reporter": "dot" };'), { reporter: 'dot' });
  assert.deepEqual(read('export default [{ reporter: "dot" }, "preset"];'), [{ reporter: 'dot' }, 'preset']);
});

test('Read a config object passed to the helper of the tool', () => {
  const expected = { e2e: { specPattern: 'e2e/*.cy.js' } };
  const config = `({ e2e: { specPattern: 'e2e/*.cy.js' } })`;
  assert.deepEqual(read(`import { defineConfig } from 'cypress'; export default defineConfig${config};`), expected);
  assert.deepEqual(read(`import { defineConfig as define } from 'cypress'; export default define${config};`), expected);
  assert.deepEqual(
    read(`const { defineConfig } = require('cypress'); module.exports = defineConfig${config};`),
    expected
  );
  assert.deepEqual(
    read(`const { defineConfig: define } = require('cypress'); module.exports = define${config};`),
    expected
  );
});

test('Read a property that follows a spread', () => {
  assert.deepEqual(
    read(`export default { ...base, reporter: 'dot', e2e: { ...preset, specPattern: 'a', supportFile: 'b' } };`),
    {
      reporter: 'dot',
      e2e: { specPattern: 'a', supportFile: 'b' },
    }
  );
});

test('Read both branches of a conditional where the shape is a list', () => {
  const readReporter = (value: string) =>
    getStaticConfig(
      _parseFile('playwright.config.ts', `export default { reporter: ${value} };`).program,
      { reporter: [{}] },
      { module: '@playwright/test', name: 'defineConfig' }
    );

  assert.deepEqual(readReporter(`'html'`), { reporter: ['html'] });
  assert.deepEqual(readReporter(`[['html', { open: 'never' }]]`), { reporter: [['html', {}]] });
  assert.deepEqual(readReporter(`(isCI ? 'github' : 'html') as string`), { reporter: ['github', 'html'] });
  assert.deepEqual(readReporter(`isCI ? [['list', { printSteps: true }], ['./ci.ts']] : 'html'`), {
    reporter: [['list', {}], ['./ci.ts'], 'html'],
  });
  assert.deepEqual(readReporter(`isCI ? 'github' : undefined`), { reporter: ['github'] });

  const notStatic = [
    'reporter',
    `isCI ? reporter : 'html'`,
    `isCI ? 'github' : isLocal ? 'list' : 'html'`,
    `isCI ? [['github'], [custom, {}]] : 'html'`,
    `isCI ? reporter : undefined`,
    `isCI ? [['github'], [custom, {}]] : [['html'], [custom, {}]]`,
    `[['html'], [custom, {}]]`,
    `[isCI ? ['github'] : ['list']]`,
    `[...(isCI ? [['github']] : []), ['html']]`,
    `isCI && 'github'`,
  ];
  for (const value of notStatic) assert.equal(readReporter(value), undefined, value);
});

test('Do not read a config that is not literal', () => {
  const notStatic = [
    '',
    'const config = {}; export default config;',
    'export default () => ({});',
    'export default { ...base };',
    `export default { reporter: 'dot', e2e: {}, ...overrides };`,
    `export default { e2e: { ...preset, supportFile: 'support.ts' } };`,
    `export default { [key]: 'dot' };`,
    'export default { __proto__: base };',
    'export default { reporter };',
    'export default { reporter: process.env.REPORTER };',
    'export default { reporter: `${name}-reporter` };',
    `export default { reporter: isCI ? 'junit' : 'spec' };`,
    'export default { get reporter() { return name; } };',
    'export default { reporter: { name: "dot" } };',
    'export default { e2e };',
    'export default { e2e: { specPattern: [...patterns] } };',
    `export default { e2e: { specPattern: ['a', pattern] } };`,
    'export default defineConfig({});',
    'function defineConfig(config) { return config; } export default defineConfig({});',
    `import { defineConfig } from './cypress/define.ts'; export default defineConfig({});`,
    `import type { defineConfig } from 'cypress'; export default defineConfig({});`,
    `import { defineComponentFramework } from 'cypress'; export default defineComponentFramework({});`,
    `import cypress from 'cypress'; export default cypress.defineConfig({});`,
    `import { defineConfig } from 'cypress'; export default defineConfig(() => ({}));`,
    `const cypress = require('cypress'); module.exports = cypress.defineConfig({});`,
    `let { defineConfig } = require('cypress'); module.exports = defineConfig({});`,
    `module.exports = { reporter: 'spec' }; module.exports.reporter = 'junit';`,
    `module.exports = { reporter: 'spec' }; console.log('loaded');`,
    `module.exports ??= { reporter: 'spec' };`,
    `module[exports] = { reporter: 'spec' };`,
    `export default { reporter: 'spec' }; module.exports = { reporter: 'junit' };`,
    'export default true;',
    `export default 'preset';`,
  ];
  for (const sourceText of notStatic) assert.equal(read(sourceText), undefined, sourceText);
});

test('Read a config without a helper, and load a config passed to any function', () => {
  const readPlain = (sourceText: string) =>
    getStaticConfig(_parseFile('.dependency-cruiser.js', sourceText).program, { extends: true });
  assert.deepEqual(readPlain("module.exports = { extends: './base' };"), { extends: './base' });
  assert.equal(readPlain("module.exports = create({ extends: './base' });"), undefined);
});
