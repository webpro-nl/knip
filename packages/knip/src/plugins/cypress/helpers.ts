import type { PluginOptions } from '../../types/config.ts';
import { isInternal, toAbsolute } from '../../util/path.ts';
import { load } from '../../util/plugin.ts';
import { builtInReporters } from '../mocha/index.ts';
import type { CypressConfig, MultiReportersConfig } from './types.ts';

export const MULTI_REPORTERS = 'cypress-multi-reporters';

// Cypress bundles Mocha 7, which has no github-actions reporter
// https://github.com/cypress-io/cypress/blob/7efbe02616865e4b5ca79d8b25c6d19e9f52b999/packages/server/lib/reporter.ts#L781-L831
const isMochaReporter = (name: string) =>
  name !== 'github-actions' && name !== 'GithubActions' && builtInReporters.has(name);

// Cypress resolves junit and teamcity itself, but only as the top-level reporter
const isCypressReporter = (name: string) => name === 'junit' || name === 'teamcity' || isMochaReporter(name);

// Reporter can be set at the top level or per testing type (e2e, component).
// https://docs.cypress.io/app/references/configuration#Reporter
const getScopes = (config: CypressConfig) => [config, config.e2e, config.component];

export const getReporters = (config: CypressConfig) => {
  const reporters = new Set<string>();
  for (const scope of getScopes(config))
    if (scope?.reporter && !isCypressReporter(scope.reporter)) reporters.add(scope.reporter);
  return reporters;
};

export const resolveDependencies = async (config: CypressConfig, options: PluginOptions) => {
  const { configFileDir } = options;
  const reporters = getReporters(config);

  for (const scope of getScopes(config)) {
    // https://github.com/YOU54F/cypress-plugins/tree/master/cypress-multi-reporters#configuring-reporters
    const reporterOptions = scope?.reporterOptions;
    if (scope?.reporter === MULTI_REPORTERS && reporterOptions) {
      let reporterConfig: MultiReportersConfig = reporterOptions;
      // With a config file, the reporters listed inline are ignored
      if (reporterOptions.configFile) {
        const configFilePath = toAbsolute(reporterOptions.configFile, configFileDir);
        if (!isInternal(configFilePath)) continue;
        reporterConfig = await load(configFilePath);
      }
      if (typeof reporterConfig === 'object' && reporterConfig.reporterEnabled) {
        // https://github.com/YOU54F/cypress-plugins/blob/master/cypress-multi-reporters/lib/MultiReporters.js#L50-L58
        const { reporterEnabled } = reporterConfig;
        for (const name of Array.isArray(reporterEnabled) ? reporterEnabled : reporterEnabled.split(',')) {
          const reporter = name.trim();
          if (!isMochaReporter(reporter)) reporters.add(reporter);
        }
      }
    }
  }
  return reporters;
};
