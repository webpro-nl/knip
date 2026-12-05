import type { IsPluginEnabled, Plugin, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { getStaticConfig, type StaticShape } from '../../typescript/ast-helpers.ts';
import { toModule, toEntryPath, toEntry } from '../../util/input.ts';
import { hasDependency } from '../../util/plugin.ts';
import { getReporters, MULTI_REPORTERS, resolveDependencies } from './helpers.ts';
import type { CypressConfig } from './types.ts';

// https://docs.cypress.io/guides/references/configuration

const title = 'Cypress';

const enablers = ['cypress'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['cypress.config.{js,ts,mjs,cjs}'];

const TEST_FILE_PATTERNS = ['cypress/e2e/**/*.cy.{js,jsx,ts,tsx}'];

const COMPONENT_TEST_FILE_PATTERNS = ['**/*.cy.{js,jsx,ts,tsx}'];

const SUPPORT_FILE_PATTERNS = [
  'cypress/support/e2e.{js,jsx,ts,tsx}',
  'cypress/support/commands.{js,ts}',
  'cypress/support/component.{js,jsx,ts,tsx}',
  'cypress/plugins/index.js', // Deprecated since Cypress v10
];

const entry = [...TEST_FILE_PATTERNS, ...SUPPORT_FILE_PATTERNS];

const getInputs = (config: CypressConfig, reporters: Set<string>, cwd: string) => {
  const specPatterns = [
    config.e2e?.specPattern ?? TEST_FILE_PATTERNS,
    config.component ? (config.component.specPattern ?? COMPONENT_TEST_FILE_PATTERNS) : [],
  ].flat();
  const supportFiles = [config.e2e?.supportFile || [], config.component?.supportFile || []].flat();
  return [
    ...Array.from(reporters, id => toModule(id)),
    ...specPatterns.map(id => toEntry(id)),
    ...(supportFiles.length > 0
      ? supportFiles.map(id => toEntryPath(id, { dir: cwd }))
      : SUPPORT_FILE_PATTERNS.map(id => toEntry(id))),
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
  // cypress-multi-reporters lists its reporters in a file, which resolveConfig reads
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
  isEnabled,
  config,
  entry,
  resolveConfig,
  resolveFromAST,
  args,
};

export default plugin;
