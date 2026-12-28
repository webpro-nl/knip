import type { Args } from '../../types/args.ts';
import type { IsLoadConfig, Plugin, ResolveConfig } from '../../types/config.ts';
import type { Input } from '../../util/input.ts';
import type { NanoStagedConfig, RunType } from './types.ts';

// https://github.com/usmanyunusov/nano-staged
// https://github.com/usmanyunusov/nano-staged/blob/v0.8.0/lib/bin.js

const title = 'Nano Staged';

const enablers = ['nano-staged'];

const config: string[] = [
  'package.json',
  '.nano-staged.{js,cjs,mjs,json}',
  'nano-staged.{js,cjs,mjs,json}',
  '.nanostagedrc',
];

const runTypes: RunType[] = ['staged', 'unstaged', 'diff'];

const isLoadConfig: IsLoadConfig = ({ isProduction }) => !isProduction;

const resolveConfig: ResolveConfig<NanoStagedConfig> = async (config, options) => {
  if (typeof config === 'function') config = { '*': config };

  if (!config) return [];

  const inputs = new Set<Input>();

  for (const entry of Object.values(config).flat()) {
    const scripts =
      typeof entry === 'function'
        ? await Promise.all(runTypes.map(type => entry({ filenames: ['./example.js'], type })))
        : [entry];
    for (const id of options.getInputsFromScripts(new Set(scripts.flat()))) inputs.add(id);
  }

  return Array.from(inputs);
};

const args: Args = {
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  isLoadConfig,
  resolveConfig,
  args,
};

export default plugin;
