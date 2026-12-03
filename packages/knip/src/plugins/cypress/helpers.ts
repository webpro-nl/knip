import type { PluginOptions } from '../../types/config.ts';
import { isInternal, toAbsolute } from '../../util/path.ts';
import { load } from '../../util/plugin.ts';
import { builtInReporters } from '../mocha/index.ts';
import type { CypressConfig } from './types.ts';

interface ReporterConfig {
  reporterEnabled: string;
}

export const MULTI_REPORTERS = 'cypress-multi-reporters';

const isExternalReporter = (name: string) => name !== 'junit' && name !== 'teamcity' && !builtInReporters.has(name);

// Reporter can be set at the top level or per testing type (e2e, component).
// https://docs.cypress.io/app/references/configuration#Reporter
const getScopes = (config: CypressConfig) => [config, config.e2e, config.component];

export const getReporters = (config: CypressConfig) => {
  const reporters = new Set<string>();
  for (const scope of getScopes(config))
    if (scope?.reporter && isExternalReporter(scope.reporter)) reporters.add(scope.reporter);
  return reporters;
};

export const resolveDependencies = async (config: CypressConfig, options: PluginOptions) => {
  const { configFileDir } = options;
  const reporters = getReporters(config);

  for (const scope of getScopes(config)) {
    // https://github.com/YOU54F/cypress-plugins/tree/master/cypress-multi-reporters#configuring-reporters
    if (scope?.reporter === MULTI_REPORTERS && scope.reporterOptions?.configFile) {
      const configFilePath = toAbsolute(scope.reporterOptions.configFile, configFileDir);
      if (isInternal(configFilePath)) {
        const reporterConfig: ReporterConfig = await load(configFilePath);
        if (typeof reporterConfig === 'object' && reporterConfig.reporterEnabled) {
          // https://github.com/YOU54F/cypress-plugins/blob/master/cypress-multi-reporters/lib/MultiReporters.js#L50-L58
          for (const name of reporterConfig.reporterEnabled.split(',')) {
            const reporter = name.trim();
            if (isExternalReporter(reporter)) reporters.add(reporter);
          }
        }
      }
    }
  }
  return reporters;
};
