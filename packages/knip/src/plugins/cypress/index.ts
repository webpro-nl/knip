import type { Plugin, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { getStaticConfig, type StaticShape } from '../../typescript/ast-helpers.ts';
import { toModule, toEntryPath, toEntry } from '../../util/input.ts';
import { getReporters, MULTI_REPORTERS, resolveDependencies } from './helpers.ts';
import type { CypressConfig } from './types.ts';

// https://docs.cypress.io/guides/references/configuration

const title = 'Cypress';

const enablers = ['cypress'];

const config = ['cypress.config.{js,ts,mjs,cjs}'];

const TEST_FILE_PATTERNS = ['cypress/e2e/**/*.cy.{js,jsx,ts,tsx}'];

const COMPONENT_TEST_FILE_PATTERNS = ['**/*.cy.{js,jsx,ts,tsx}'];

const E2E_SUPPORT_FILE = 'cypress/support/e2e.{js,jsx,ts,tsx}';
const COMPONENT_SUPPORT_FILE = 'cypress/support/component.{js,jsx,ts,tsx}';

const SUPPORT_FILE_PATTERNS = [
  E2E_SUPPORT_FILE,
  'cypress/support/commands.{js,ts}',
  COMPONENT_SUPPORT_FILE,
  'cypress/plugins/index.js', // Deprecated since Cypress v10
];

const entry = [...TEST_FILE_PATTERNS, ...SUPPORT_FILE_PATTERNS];

const getInputs = (config: CypressConfig, reporters: Set<string>, cwd: string) => {
  const entryPatterns = [
    config.e2e?.specPattern ?? TEST_FILE_PATTERNS,
    config.component ? (config.component.specPattern ?? COMPONENT_TEST_FILE_PATTERNS) : [],
  ].flat();
  const supportFiles = [config.e2e?.supportFile || [], config.component?.supportFile || []].flat();
  if (supportFiles.length === 0) {
    entryPatterns.push(...SUPPORT_FILE_PATTERNS);
  } else {
    if (config.e2e && config.e2e.supportFile === undefined) entryPatterns.push(E2E_SUPPORT_FILE);
    if (config.component && config.component.supportFile === undefined) entryPatterns.push(COMPONENT_SUPPORT_FILE);
  }
  return [
    ...Array.from(reporters, id => toModule(id)),
    ...entryPatterns.map(id => toEntry(id)),
    ...supportFiles.map(id => toEntryPath(id, { dir: cwd })),
  ];
};

const resolveConfig: ResolveConfig<CypressConfig> = async (localConfig, options) =>
  getInputs(localConfig, await resolveDependencies(localConfig, options), options.cwd);

const testingType = { specPattern: true, supportFile: true, reporter: true } satisfies StaticShape;

const staticShape = { reporter: true, e2e: testingType, component: testingType } satisfies StaticShape;

const defineConfig = { module: 'cypress', name: 'defineConfig' };

const resolveFromAST: ResolveFromAST = (program, options) => {
  const config: CypressConfig | undefined = getStaticConfig(program, staticShape, defineConfig);
  if (!config) return { isLoadConfig: true };
  const reporters = getReporters(config);
  // cypress-multi-reporters lists its reporters in its options or in a file, which resolveConfig reads
  if (reporters.has(MULTI_REPORTERS)) return { isLoadConfig: true };
  return { inputs: getInputs(config, reporters, options.cwd), isLoadConfig: false };
};

const args = {
  config: ['config-file'],
  alias: { 'config-file': ['C'] },
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  resolveConfig,
  resolveFromAST,
  args,
};

export default plugin;
