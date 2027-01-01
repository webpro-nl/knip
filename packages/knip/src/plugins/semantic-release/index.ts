import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toConfig, toModule, toDependency } from '../../util/input.ts';
import { isInternal, toAbsolute } from '../../util/path.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';
import type { PluginOptions, SemanticReleaseConfig } from './types.ts';

// https://github.com/semantic-release/semantic-release/blob/master/docs/usage/configuration.md#configuration-file
// https://github.com/semantic-release/semantic-release/blob/v25.0.9/lib/get-config.js
// https://github.com/semantic-release/semantic-release/blob/v25.0.9/cli.js
// https://github.com/semantic-release/commit-analyzer/blob/master/lib/load-parser-config.js
// https://github.com/semantic-release/release-notes-generator/blob/master/lib/load-changelog-config.js
// https://github.com/semantic-release/semantic-release/blob/v25.0.9/lib/plugins/normalize.js
// https://github.com/semantic-release/exec/blob/v7.1.0/index.js
// https://github.com/semantic-release/exec/blob/v7.1.0/lib/exec.js

const title = 'Semantic Release';

const enablers = ['semantic-release'];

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

const steps = [
  'verifyConditions',
  'analyzeCommits',
  'verifyRelease',
  'generateNotes',
  'prepare',
  'publish',
  'addChannel',
  'success',
  'fail',
] as const;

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
  const stepPlugins = steps.flatMap(step => [config?.[step] ?? []].flat());
  const plugins = [...(config?.plugins ?? defaultPlugins), ...stepPlugins].flatMap(
    (plugin): [string, PluginOptions?][] => {
      if (Array.isArray(plugin)) return [plugin];
      if (typeof plugin === 'string') return [[plugin]];
      return typeof plugin?.path === 'string' ? [[plugin.path, plugin]] : [];
    }
  );
  if (!plugins.some(([id]) => id === analyzer)) plugins.push([analyzer]);
  for (const [id, local] of plugins) {
    if (!excludePackages.includes(id)) inputs.push(toModule(id));
    if (id === exec) {
      const execOptions: PluginOptions = { ...config, ...local };
      const cwd = execOptions.execCwd ? toAbsolute(execOptions.execCwd, options.cwd) : options.cwd;
      const commands = steps.map(step => execOptions[`${step}Cmd`]);
      // `cmd` runs for each hook without a command of its own
      if (commands.some(command => !command)) commands.push(execOptions.cmd);
      const scripts = commands.filter((command): command is string => typeof command === 'string');
      for (const input of options.getInputsFromScripts(scripts, { optionalBinaries: true, cwd }))
        inputs.push({ ...input, dir: input.dir ?? cwd });
    }
    if (!changelogPlugins.includes(id)) continue;
    const step = config?.[id === analyzer ? 'analyzeCommits' : 'generateNotes'];
    // A step's options without `path` go to the plugins that provide the step
    const stepOptions = step && typeof step === 'object' && !Array.isArray(step) && !step.path ? step : undefined;
    const { preset, config: changelogConfig } = {
      preset: config?.preset,
      config: config?.config,
      ...local,
      ...stepOptions,
    };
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
  isRootOnly,
  packageJsonPath,
  config,
  resolveConfig,
  args,
};

export default plugin;
