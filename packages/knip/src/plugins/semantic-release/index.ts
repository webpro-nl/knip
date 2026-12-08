import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toConfig, toModule, toDependency } from '../../util/input.ts';
import { isInternal, toAbsolute } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';
import type { PluginOptions, SemanticReleaseConfig } from './types.ts';

// https://github.com/semantic-release/semantic-release/blob/master/docs/usage/configuration.md#configuration-file
// https://github.com/semantic-release/semantic-release/blob/v25.0.9/lib/get-config.js
// https://github.com/semantic-release/semantic-release/blob/v25.0.9/cli.js
// https://github.com/semantic-release/commit-analyzer/blob/master/lib/load-parser-config.js
// https://github.com/semantic-release/release-notes-generator/blob/master/lib/load-changelog-config.js
// https://github.com/semantic-release/exec/blob/v7.1.0/lib/exec.js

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

const analyzer = '@semantic-release/commit-analyzer';

const changelogPlugins = [analyzer, '@semantic-release/release-notes-generator'];

const exec = '@semantic-release/exec';

const defaultPlugins = [
  analyzer,
  '@semantic-release/release-notes-generator',
  '@semantic-release/npm',
  '@semantic-release/github',
];

const resolveConfig: ResolveConfig<SemanticReleaseConfig> = (config, options) => {
  const inputs: Input[] = [];
  for (const id of [config?.extends ?? []].flat()) {
    if (isInternal(id)) inputs.push(toConfig('semantic-release', id, { containingFilePath: options.configFilePath }));
    else inputs.push(toDependency(id));
  }
  const plugins = (config?.plugins ?? defaultPlugins).map((plugin): [string, PluginOptions?] =>
    Array.isArray(plugin) ? plugin : [plugin]
  );
  if (!plugins.some(([id]) => id === analyzer)) plugins.push([analyzer]);
  for (const [id, local] of plugins) {
    if (!excludePackages.includes(id)) inputs.push(toModule(id));
    if (id === exec && local) {
      const cwd = local.execCwd ? toAbsolute(local.execCwd, options.cwd) : options.cwd;
      const scripts: string[] = [];
      for (const [key, value] of Object.entries(local))
        if (key.endsWith('Cmd') && typeof value === 'string') scripts.push(value);
      for (const input of options.getInputsFromScripts(scripts, { optionalBinaries: true, cwd }))
        inputs.push({ ...input, dir: input.dir ?? cwd });
    }
    if (!changelogPlugins.includes(id)) continue;
    const { preset, config: changelogConfig } = { preset: config?.preset, config: config?.config, ...local };
    if (preset) {
      const name = `conventional-changelog-${preset.toLowerCase()}`;
      if (!excludePackages.includes(name)) inputs.push(toDependency(name));
    } else if (changelogConfig) {
      inputs.push(toModule(changelogConfig, { dir: options.cwd }));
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
