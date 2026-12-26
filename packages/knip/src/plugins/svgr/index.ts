import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { parseYAML } from '../../util/fs.ts';
import { type Input, toConfig, toDependency, toEntryPath } from '../../util/input.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';
import type { SvgrConfig } from './types.ts';

// https://react-svgr.com/docs/configuration-files/
// https://github.com/gregberge/svgr/blob/v8.1.0/packages/core/src/config.ts
// https://github.com/cosmiconfig/cosmiconfig/blob/cosmiconfig-v8.3.6/src/index.ts

const title = 'SVGR';

const enablers = ['@svgr/cli', '@svgr/core'];

const config = ['package.json', ...toCosmiconfig('svgr')];

const resolveConfig: ResolveConfig<SvgrConfig | string> = async (localConfig, options) => {
  const config = typeof localConfig === 'string' ? await parseYAML(localConfig).catch(() => undefined) : localConfig;
  if (!Array.isArray(config?.plugins)) return [];
  const inputs: Input[] = [];
  for (const plugin of config.plugins) {
    if (typeof plugin === 'string' && plugin) {
      inputs.push(toDependency(plugin, { dir: options.cwd, alsoReferenceOwner: true }));
    }
  }
  return inputs;
};

const args: Args = {
  binaries: ['svgr', '@svgr/cli'],
  string: ['config-file', 'template', 'index-template'],
  resolveInputs: (parsed, { cwd }) => {
    const inputs: Input[] = [];
    const configFile = [parsed['config-file']].flat().at(-1);
    if (typeof configFile === 'string' && configFile && [parsed['runtime-config']].flat().at(-1) !== false) {
      inputs.push(toConfig('svgr', configFile, { dir: cwd }));
    }
    for (const value of [parsed.template, parsed['index-template']].flat()) {
      if (typeof value === 'string' && value) inputs.push(toEntryPath(value, { dir: cwd }));
    }
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
