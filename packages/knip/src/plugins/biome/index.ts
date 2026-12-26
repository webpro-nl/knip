import type { Args } from '../../types/args.ts';
import type { Plugin, PluginOptions, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toConfig } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import type { BiomeConfig } from './types.ts';

// https://biomejs.dev/reference/cli/

const title = 'Biome';

const enablers = ['@biomejs/biome'];

const config: string[] = ['biome.json', 'biome.jsonc', '.biome.json', '.biome.jsonc'];

const isRootConfigReference = (specifier: string) => specifier === '//';

const resolveExtends = (extendsArray: string[], options: PluginOptions): Input[] => {
  return extendsArray.map(specifier => {
    if (isRootConfigReference(specifier)) {
      return toConfig('biome', join(options.rootCwd, 'biome'));
    }

    return toConfig('biome', specifier);
  });
};

const resolveConfig: ResolveConfig<BiomeConfig> = (config, options) => {
  return [...resolveExtends(arrayify(config.extends), options)];
};

const toConfigPath = (id: string) => (/\.jsonc?$/.test(id) ? id : `./${join(id, 'biome')}`);

const args: Args = {
  binaries: ['biome', '@biomejs/biome'],
  config: [['config-path', toConfigPath]],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
