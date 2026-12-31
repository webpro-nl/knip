import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule, toEntry } from '../../util/input.ts';
import { toAbsolute } from '../../util/path.ts';
import type { ReactCosmosConfig } from './types.ts';

// https://reactcosmos.org/docs
// https://github.com/react-cosmos/react-cosmos/blob/v7.5.1/packages/react-cosmos/src/userModules/shared.ts
// https://github.com/react-cosmos/react-cosmos/blob/v7.5.1/packages/react-cosmos/src/cosmosConfig/createCosmosConfig.ts

const title = 'React Cosmos';

const enablers = ['react-cosmos'];

const config = ['cosmos.config.json'];

const ext = '{js,jsx,ts,tsx,md,mdx}';

const getEntryPatterns = (fixturesDir = '__fixtures__', suffix = 'fixture') => [
  `**/${fixturesDir}/**/*.${ext}`,
  `**/*.${suffix}.${ext}`,
  `**/${suffix}.${ext}`,
  '**/cosmos.decorator.{js,jsx,ts,tsx}',
];

const entry = getEntryPatterns();

const resolveConfig: ResolveConfig<ReactCosmosConfig> = async (localConfig, { configFileDir }) => {
  const { rootDir = '.', fixturesDir, fixtureFileSuffix, globalImports = [] } = localConfig;
  const dir = toAbsolute(rootDir, configFileDir);
  return getEntryPatterns(fixturesDir, fixtureFileSuffix)
    .map(id => toEntry(id))
    .concat((localConfig?.plugins ?? []).map(id => toModule(id)))
    .concat(globalImports.map(id => toModule(id, { dir })));
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  resolveConfig,
};

export default plugin;
