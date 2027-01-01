import type { Args } from '../../types/args.ts';
import type { Plugin, RegisterVisitors, ResolveConfig } from '../../types/config.ts';
import { type Input, toConfig, toEntry, toDependency } from '../../util/input.ts';
import { toAbsolute } from '../../util/path.ts';
import { clientToPackages } from './helpers.ts';
import type { KnexConfig } from './types.ts';
import { createKnexClientVisitor } from './visitors/clientCall.ts';

// https://knexjs.org
// https://github.com/knex/knex/blob/3.3.0/lib/migrations/migrate/migrator-configuration-merger.js
// https://github.com/knex/knex/blob/3.3.0/lib/migrations/seed/seeder-configuration-merger.js

const title = 'Knex';

const enablers = ['knex'];

const config = ['knexfile.{js,cjs,mjs,ts,cts,mts}'];

const defaultLoadExtensions = ['.js', '.cjs', '.ts'];

const processKnexConfig = (config: KnexConfig, dir: string): Input[] => {
  const inputs: Input[] = [];
  if (config.client) {
    const packages = clientToPackages(config.client);
    inputs.push(...packages.map(pkg => toDependency(pkg, { production: true, optional: true })));
  }
  for (const { directory, loadExtensions = defaultLoadExtensions } of [
    { directory: './migrations', ...config.migrations },
    { directory: './seeds', ...config.seeds },
  ]) {
    for (const id of [directory].flat()) {
      for (const extension of loadExtensions) inputs.push(toEntry(`${id}/*${extension}`, { dir }));
    }
  }
  return inputs;
};

const resolveConfig: ResolveConfig<KnexConfig | Record<string, KnexConfig>> = (config, { configFileDir }) => {
  const configs =
    'client' in config && config.client ? [config as KnexConfig] : Object.values(config as Record<string, KnexConfig>);

  return configs.flatMap(cfg => (typeof cfg === 'object' && cfg !== null ? processKnexConfig(cfg, configFileDir) : []));
};

const registerVisitors: RegisterVisitors = ({ ctx, registerVisitor }) => {
  registerVisitor(createKnexClientVisitor(ctx));
};

const args: Args = {
  string: ['cwd', 'knexfile'],
  resolveInputs: (parsed, { cwd }) =>
    parsed.knexfile ? [toConfig('knex', parsed.knexfile, { dir: parsed.cwd ? toAbsolute(parsed.cwd, cwd) : cwd })] : [],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  registerVisitors,
  args,
};

export default plugin;
