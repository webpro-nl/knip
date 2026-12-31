import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import type { Input } from '../../util/input.ts';
import type { NanoStagedConfig } from './types.ts';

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

const resolveConfig: ResolveConfig<NanoStagedConfig> = async (config, options) => {
  if (options.isProduction) return [];

  if (!config) return [];

  // A function is used as the command for all files, like `{ '*': config }`
  const entries = typeof config === 'function' ? [config] : Object.values(config).flat();

  const inputs = new Set<Input>();

  for (const entry of entries) {
    const api = { filenames: ['./example.js'] };
    const scripts = [typeof entry === 'function' ? await entry(api) : entry].flat();
    for (const id of options.getInputsFromScripts(scripts)) inputs.add(id);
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
  resolveConfig,
  args,
};

export default plugin;
