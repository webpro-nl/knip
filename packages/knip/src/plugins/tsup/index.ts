import type { Args } from '../../types/args.ts';
import type { IsLoadConfig, Plugin, PluginOptions, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { collectPropertyValues } from '../../typescript/ast-helpers.ts';
import { arrayify } from '../../util/array.ts';
import { toEntry, toEntryPath } from '../../util/input.ts';
import type { TsupConfig } from './types.ts';

// https://paka.dev/npm/tsup/api
// https://github.com/egoist/tsup/blob/dev/src/load.ts
// https://github.com/egoist/tsup/blob/198479b814f5981032dc0b7cd52c4b9e4b699ac3/src/cli-main.ts

const title = 'tsup';

const enablers = ['tsup'];

const config = ['tsup.config.{js,ts,cjs,mjs,cts,mts,json}', 'package.json'];

const isLoadConfig: IsLoadConfig = ({ configFileName }) =>
  configFileName === 'package.json' || configFileName.endsWith('.json');

const getInputsFromCommands = (commands: Set<string>, options: PluginOptions) => {
  const inputs = options.getInputsFromScripts(commands);
  for (const input of inputs) input.dir ??= options.cwd;
  return inputs;
};

// https://esbuild.github.io/api/#inject
const toInjectEntries = (ids: Iterable<string>, dir: string) =>
  Array.from(ids, id => toEntryPath(id, { dir, production: true }));

const resolveConfig: ResolveConfig<TsupConfig> = async (config, options) => {
  if (typeof config === 'function') config = await config({});

  const configs = [config].flat();
  const entryPatterns = configs
    .flatMap(config => {
      if (!config.entry) return [];
      if (Array.isArray(config.entry)) return config.entry;
      return Object.values(config.entry);
    })
    .map(id => toEntry(id, { production: true, allowIncludeExports: true }));

  const commands = new Set<string>();
  for (const { onSuccess } of configs) if (typeof onSuccess === 'string') commands.add(onSuccess);

  const injects = configs.flatMap(config => config.inject ?? []);

  return [...entryPatterns, ...toInjectEntries(injects, options.cwd), ...getInputsFromCommands(commands, options)];
};

const resolveFromAST: ResolveFromAST = (program, options) => [
  ...Array.from(collectPropertyValues(program, 'entry', options.configFileDir), id =>
    toEntry(id, { production: true, allowIncludeExports: true })
  ),
  ...toInjectEntries(collectPropertyValues(program, 'inject', options.configFileDir), options.cwd),
  ...getInputsFromCommands(collectPropertyValues(program, 'onSuccess'), options),
];

const args: Args = {
  config: true,
  boolean: ['clean'],
  string: ['inject'],
  fromArgs: ['onSuccess'],
  resolveInputs: (parsed, { cwd }) => {
    const inputs = toInjectEntries(arrayify(parsed.inject), cwd);
    if (typeof parsed.entry !== 'object') {
      for (const id of parsed._) inputs.push(toEntry(id, { production: true, allowIncludeExports: true }));
      return inputs;
    }

    for (const id of Object.values(parsed.entry)) {
      if (typeof id === 'string')
        inputs.push(toEntryPath(id, { dir: cwd, production: true, allowIncludeExports: true }));
    }
    return inputs;
  },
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
