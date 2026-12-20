import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toConfig } from '../../util/input.ts';
import type { Entry, LintStagedConfig } from './types.ts';

// https://github.com/okonet/lint-staged
// https://github.com/lint-staged/lint-staged/blob/v17.7.1/lib/cli.js

const title = 'lint-staged';

const enablers = ['lint-staged'];

const config = [
  'package.{json,yaml,yml}',
  '.lintstagedrc',
  '.lintstagedrc.{json,yaml,yml,mjs,mts,js,ts,cjs,cts}',
  'lint-staged.config.{mjs,mts,js,ts,cjs,cts}',
];

const resolveEntry = async (value: Entry): Promise<string[]> => {
  if (Array.isArray(value)) return (await Promise.all(value.map(resolveEntry))).flat();
  if (typeof value === 'function') return arrayify(await value([]));
  return typeof value === 'string' ? [value] : [];
};

const resolveConfig: ResolveConfig<LintStagedConfig> = async (config, options) => {
  if (options.isProduction) return [];

  const cfg = typeof config === 'function' ? await config([]) : config;

  if (!cfg) return [];

  const inputs = new Set<Input>();

  for (const [key, entry] of Object.entries(cfg)) {
    // Skip non-glob keys (comments, metadata, etc.)
    if (key.startsWith('_')) continue;

    const scripts = await resolveEntry(entry);
    for (const id of options.getInputsFromScripts(scripts)) inputs.add(id);
  }

  return Array.from(inputs);
};

// `--config -` reads the config from stdin
const args: Args = {
  string: ['config'],
  alias: { config: ['c'] },
  resolveInputs: (parsed, { cwd }) =>
    typeof parsed.config === 'string' && parsed.config !== '-'
      ? [toConfig('lint-staged', parsed.config, { dir: cwd })]
      : [],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
