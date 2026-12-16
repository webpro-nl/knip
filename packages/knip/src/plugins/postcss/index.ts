import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toModule, toDependency } from '../../util/input.ts';
import { getSpecifiers } from '../../util/plugin.ts';
import { toLilconfig } from '../../util/plugin-config.ts';
import type { Options, PostCSSConfig } from './types.ts';

// https://github.com/postcss/postcss-load-config/blob/main/src/index.js#L110
// Additionally postcss.config.json is loaded by nextjs
// https://github.com/postcss/postcss-cli/blob/12.0.0/lib/args.js#L51-L71

const title = 'PostCSS';

const enablers = ['postcss', 'postcss-cli', 'next', '@tailwindcss/postcss'];

const config = [
  'package.json',
  'postcss.config.json',
  ...toLilconfig('postcss', { configDir: false, additionalExtensions: ['mts', 'cts', 'yaml', 'yml'] }),
];

// postcss-load-config reads plugins before a config promise settles, but propagates a rejection.
const resolveConfig: ResolveConfig<PostCSSConfig> = async (localConfig, options) => {
  if (typeof localConfig !== 'function') return resolveOptions(localConfig);
  const envs = new Set([process.env.NODE_ENV, 'development', 'production']);
  const inputs: Input[] = [];
  for (const env of envs) {
    const config = localConfig({ cwd: options.cwd, env });
    if (config instanceof Promise) await config;
    else inputs.push(...resolveOptions(config));
  }
  return inputs;
};

const resolveOptions = (config: Options) => {
  const plugins = config.plugins
    ? Array.isArray(config.plugins)
      ? getSpecifiers(config.plugins)
      : Object.entries(config.plugins)
          .filter(([, options]) => options !== false)
          .map(([plugin]) => plugin)
    : [];

  const inputs = plugins.map(id => toModule(id));

  for (const id of [config.parser, config.syntax, config.stringifier]) {
    if (typeof id === 'string') inputs.push(toModule(id));
  }

  if (plugins.includes('tailwindcss')) {
    // Because postcss is not included in peerDependencies of tailwindcss
    return [...inputs, toDependency('postcss')];
  }

  return plugins.includes('@tailwindcss/postcss') ? [...inputs, toDependency('postcss', { optional: true })] : inputs;
};

const args: Args = {
  alias: { use: ['u'] },
  resolve: ['use', 'parser', 'syntax', 'stringifier'],
  // yargs reads every value up to the next flag into the `--use` array; postcss-cli 2 read one, so input files may follow
  args: args => {
    let isUseList = false;
    return args.flatMap(arg => {
      if (!arg.startsWith('-')) return isUseList && !arg.endsWith('.css') ? ['--use', arg] : [arg];
      isUseList = arg === '-u' || arg === '--use';
      return isUseList ? [] : [arg];
    });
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
