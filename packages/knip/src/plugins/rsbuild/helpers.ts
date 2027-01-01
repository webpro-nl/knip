import type { Configuration } from 'webpack';
import { isObject } from '../../util/validation.ts';
import type { RspackBaseConfig, RspackConfigHelpers } from './types.ts';

const merge = (target: unknown, source: unknown): unknown => {
  if (Array.isArray(target) && Array.isArray(source)) return [...target, ...source];
  if (!isObject(target) || !isObject(source)) return source ?? target;
  const merged = { ...target };
  for (const key in source) merged[key] = merge(target[key], source[key]);
  return merged;
};

// Knip doesn't read the plugins that come with Rspack, so each export is the same empty function
// Without a `then`, or awaiting one of its instances would never settle
const rspack: any = new Proxy(function () {}, { get: (_, key) => (key === 'then' ? undefined : rspack) });

// https://rsbuild.rs/config/tools/rspack#utils
// https://github.com/web-infra-dev/rsbuild/blob/v2.4.0/packages/core/src/rspackConfig.ts
export const getRspackConfigHelpers = (config: RspackBaseConfig): RspackConfigHelpers => ({
  rspack,
  addRules: rules => void config.module.rules.unshift(...[rules].flat()),
  appendRules: rules => void config.module.rules.push(...[rules].flat()),
  prependPlugins: plugins => void config.plugins.unshift(...[plugins].flat()),
  appendPlugins: plugins => void config.plugins.push(...[plugins].flat()),
  // The built-in plugins are not in the config here
  removePlugin: () => {},
  mergeConfig: (...configs) =>
    configs.flat().reduce<Configuration>((a, b) => (b ? (merge(a, b) as Configuration) : a), {}),
});
