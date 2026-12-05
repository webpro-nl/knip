import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule, toDependency } from '../../util/input.ts';
import { hasDependency } from '../../util/plugin.ts';
import { toLilconfig } from '../../util/plugin-config.ts';
import type { Options, PostCSSConfig } from './types.ts';

// https://github.com/postcss/postcss-load-config/blob/main/src/index.js#L110
// Additionally postcss.config.json is loaded by nextjs

const title = 'PostCSS';

const enablers = ['postcss', 'postcss-cli', 'next', '@tailwindcss/postcss'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = [
  'package.json',
  'postcss.config.json',
  ...toLilconfig('postcss', { configDir: false, additionalExtensions: ['mts', 'cts', 'yaml', 'yml'] }),
];

// postcss-load-config calls a function config with `{ cwd, env }` and does not await its result
const resolveConfig: ResolveConfig<PostCSSConfig> = (localConfig, options) => {
  if (typeof localConfig !== 'function') return resolveOptions(localConfig);
  const envs = new Set([process.env.NODE_ENV, 'development', 'production']);
  return Array.from(envs).flatMap(env => {
    const config = localConfig({ cwd: options.cwd, env });
    if (!(config instanceof Promise)) return resolveOptions(config);
    config.catch(() => {});
    return [];
  });
};

const resolveOptions = (config: Options) => {
  const plugins = config.plugins
    ? (Array.isArray(config.plugins)
        ? config.plugins
        : Object.entries(config.plugins)
            .filter(([, options]) => options !== false)
            .map(([plugin]) => plugin)
      ).flatMap(plugin => {
        if (typeof plugin === 'string') return plugin;
        if (Array.isArray(plugin) && typeof plugin[0] === 'string') return plugin[0];
        return [];
      })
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

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  resolveConfig,
};

export default plugin;
