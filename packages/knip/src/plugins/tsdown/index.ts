import type { Args } from '../../types/args.ts';
import type { IsLoadConfig, Plugin, PluginOptions, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { collectPropertyValues } from '../../typescript/ast-helpers.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toDependency, toEntry } from '../../util/input.ts';
import type { Entry, Options, TsdownConfig } from './types.ts';

// https://github.com/rolldown/tsdown/blob/main/src/options/index.ts

const title = 'tsdown';

const enablers = ['tsdown'];

const config = ['tsdown.config.{ts,mts,cts,js,mjs,cjs,json}', 'package.json'];

const sourcemapModes = new Set(['inline', 'hidden']);
const subcommands = new Set(['create', 'migrate']);

const isLoadConfig: IsLoadConfig = ({ configFileName }) =>
  configFileName === 'package.json' || configFileName.endsWith('.json');

const normalizeEntry = (entry: Entry | undefined): string[] => {
  if (!entry) return [];

  if (typeof entry === 'string') {
    return [entry];
  }

  if (Array.isArray(entry)) {
    return entry.flatMap(normalizeEntry);
  }

  return Object.values(entry).flatMap(value => (Array.isArray(value) ? value : [value]));
};

const getInputsFromCommands = (commands: Set<string> | string[], options: PluginOptions) => {
  const inputs = options.getInputsFromScripts(commands);
  for (const input of inputs) input.dir ??= options.cwd;
  return inputs;
};

export const resolveOptions = (config: Options, options: PluginOptions): Input[] => [
  ...normalizeEntry(config.entry).map(id => toEntry(id, { production: true, allowIncludeExports: true })),
  ...arrayify(config.deps?.neverBundle).map(id => toDependency(id, { optional: true })),
  ...(typeof config.onSuccess === 'string' ? getInputsFromCommands([config.onSuccess], options) : []),
];

const resolveConfig: ResolveConfig<TsdownConfig> = async (config, options) => {
  if (typeof config === 'function') config = await config({});
  return [config].flat().flatMap(config => resolveOptions(config, options));
};

const resolveFromAST: ResolveFromAST = (program, options) => [
  ...Array.from(collectPropertyValues(program, 'entry'), id =>
    toEntry(id, { production: true, allowIncludeExports: true })
  ),
  ...Array.from(collectPropertyValues(program, 'neverBundle'), id => toDependency(id, { optional: true })),
  ...getInputsFromCommands(collectPropertyValues(program, 'onSuccess'), options),
];

const args: Args = {
  config: true,
  args: args => {
    if (subcommands.has(args[0])) return [];
    return args.filter((arg, index) => {
      const previous = args[index - 1];
      if (previous === '--sourcemap' && sourcemapModes.has(arg)) return false;
      return previous !== '--watch' || arg.startsWith('-');
    });
  },
  boolean: [
    'attw',
    'clean',
    'deps.skip-node-modules-bundle',
    'deps.skipNodeModulesBundle',
    'devtools',
    'dts',
    'exe',
    'exports',
    'fail-on-warn',
    'failOnWarn',
    'minify',
    'publint',
    'report',
    'shims',
    'silent',
    'sourcemap',
    'treeshake',
    'unbundle',
    'unused',
    'write',
  ],
  fromArgs: ['on-success', 'onSuccess'],
  resolveInputs: parsed => [
    ...[...parsed._, ...normalizeEntry(parsed.entry)].map(id =>
      toEntry(id, { production: true, allowIncludeExports: true })
    ),
    ...[parsed.deps?.neverBundle, parsed.deps?.['never-bundle'], parsed.external]
      .flat()
      .filter(id => typeof id === 'string')
      .map(id => toDependency(id, { optional: true })),
    ...(parsed.publint ? [toDependency('publint', { optional: true })] : []),
    ...(parsed.attw ? [toDependency('@arethetypeswrong/core', { optional: true })] : []),
  ],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  isLoadConfig,
  resolveConfig,
  resolveFromAST,
  args,
};

export default plugin;
