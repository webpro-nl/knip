import { createRequire } from 'node:module';
import type { Configuration } from 'webpack';
import { isObject } from '../../util/validation.ts';
import type { RspackBaseConfig, RspackConfigHelpers } from './types.ts';

const merge = (target: unknown, source: unknown): unknown => {
  if (Array.isArray(target) && Array.isArray(source)) return [...target, ...source];
  if (!isObject(target) || !isObject(source)) return source;
  const merged = { ...target };
  for (const key in source) merged[key] = merge(target[key], source[key]);
  return merged;
};

export const getRspack = (configFilePath: string) => {
  try {
    return createRequire(configFilePath)('@rsbuild/core').rspack;
  } catch {}
};

// https://rsbuild.rs/config/tools/rspack#utils
// https://github.com/web-infra-dev/rsbuild/blob/v2.4.0/packages/core/src/rspackConfig.ts
export const getRspackConfigHelpers = (config: RspackBaseConfig): RspackConfigHelpers => ({
  addRules: rules => void config.module.rules.unshift(...[rules].flat()),
  appendRules: rules => void config.module.rules.push(...[rules].flat()),
  prependPlugins: plugins => void config.plugins.unshift(...[plugins].flat()),
  appendPlugins: plugins => void config.plugins.push(...[plugins].flat()),
  // The built-in plugins are not in the config here
  removePlugin: () => {},
  mergeConfig: (...configs) => configs.flat().reduce<Configuration>((a, b) => merge(a, b) as Configuration, {}),
});
