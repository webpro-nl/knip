import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toConfig, toModule, toDependency } from '../../util/input.ts';
import { isInternal } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';
import type { PluginOptions, SemanticReleaseConfig } from './types.ts';

// https://github.com/semantic-release/semantic-release/blob/master/docs/usage/configuration.md#configuration-file
// https://github.com/semantic-release/semantic-release/blob/v25.0.9/lib/get-config.js
// https://github.com/semantic-release/semantic-release/blob/v25.0.9/cli.js
// https://github.com/semantic-release/commit-analyzer/blob/master/lib/load-parser-config.js
// https://github.com/semantic-release/release-notes-generator/blob/master/lib/load-changelog-config.js

const title = 'Semantic Release';

const enablers = ['semantic-release'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const isRootOnly = true;

const packageJsonPath = 'release';

const config = ['package.json', ...toCosmiconfig('release')];

const excludePackages = [
  '@semantic-release/commit-analyzer',
  '@semantic-release/github',
  '@semantic-release/npm',
  '@semantic-release/release-notes-generator',
  'conventional-changelog-angular',
];

const changelogPlugins = ['@semantic-release/commit-analyzer', '@semantic-release/release-notes-generator'];

const resolveConfig: ResolveConfig<SemanticReleaseConfig> = (config, options) => {
  const inputs: Input[] = [];
  for (const id of [config?.extends ?? []].flat()) {
    if (isInternal(id)) inputs.push(toConfig('semantic-release', id, { containingFilePath: options.configFilePath }));
    else inputs.push(toDependency(id));
  }
  const pluginOptions = new Map<string, PluginOptions | undefined>();
  for (const plugin of config?.plugins ?? []) {
    const [id, opts] = Array.isArray(plugin) ? plugin : [plugin];
    if (!excludePackages.includes(id)) inputs.push(toModule(id));
    pluginOptions.set(id, opts);
  }
  for (const pluginName of changelogPlugins) {
    const local = pluginOptions.get(pluginName);
    const { preset, config: id } = { preset: config?.preset, config: config?.config, ...local };
    if (typeof preset === 'string') {
      const name = `conventional-changelog-${preset.toLowerCase()}`;
      if (!excludePackages.includes(name)) inputs.push(toDependency(name));
    } else if (typeof id === 'string') {
      inputs.push(toModule(id, { dir: options.cwd }));
    }
  }
  return inputs;
};

const args: Args = {
  alias: { extends: ['e'] },
  resolveInputs: (parsed, { cwd }) => {
    if (parsed.extends === 'false') return [];
    const inputs: Input[] = [];
    for (const value of [parsed.extends ?? []].flat()) {
      for (const part of String(value).split(',')) {
        const id = part.trim();
        if (isInternal(id)) inputs.push(toConfig('semantic-release', id, { dir: cwd }));
        else inputs.push(toDependency(id));
      }
    }
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  isRootOnly,
  packageJsonPath,
  config,
  resolveConfig,
  args,
};

export default plugin;
