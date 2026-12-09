import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule, toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import type { ReactCosmosConfig } from './types.ts';

// https://reactcosmos.org/docs

const title = 'React Cosmos';

const enablers = ['react-cosmos'];

const config = ['cosmos.config.json'];

const ext = '{js,jsx,ts,tsx,md,mdx}';

const fixtureEntry = [`**/*.fixture.${ext}`, `__fixtures__/**/*.${ext}`, `**/fixture.${ext}`];

const decoratorEntry = ['**/cosmos.decorator.{jsx,tsx}'];

const entry = [...fixtureEntry, ...decoratorEntry];

const resolveConfig: ResolveConfig<ReactCosmosConfig> = async localConfig => {
  const { fixturesDir, fixtureFileSuffix } = localConfig;
  const entries = [
    join(fixturesDir ?? '__fixtures__', `**/*.${ext}`),
    join(fixturesDir ?? '', `**/*.${fixtureFileSuffix ?? 'fixture'}.${ext}`),
    join(fixturesDir ?? '', `**/${fixtureFileSuffix ?? 'fixture'}.${ext}`),
  ];
  return [...entries, ...decoratorEntry]
    .map(id => toEntry(id))
    .concat((localConfig?.plugins ?? []).map(id => toModule(id)));
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  resolveConfig,
};

export default plugin;
