import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { toEntryPath, toDependency } from '../../util/input.ts';
import { _load } from '../../util/loader.ts';
import { get } from '../../util/object.ts';
import { isInternal, join, toAbsolute } from '../../util/path.ts';
import type { EsbuildConfig, PluginConfig } from './types.ts';

// https://www.serverless.com/framework/docs
// https://github.com/serverless/serverless/blob/v3.40.0/lib/cli/commands-schema/common-options/service.js

const title = 'Serverless Framework';

const enablers = ['serverless'];

export const config = ['serverless.{js,cjs,mjs,ts,cts,mts,yml,yaml}'];

const fileVariable = /^\$\{file\(([^()$]+)\)(?::([^\s,}]+))?/;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const resolveFileVariable = async (value: unknown, dir: string): Promise<unknown> => {
  const match = typeof value === 'string' && value.match(fileVariable);
  if (!match) return value;
  try {
    const content = await _load(toAbsolute(match[1].trim(), dir));
    return match[2] ? get(content, match[2]) : content;
  } catch {
    return undefined;
  }
};

const handlerToEntry = (handler: string, dir: string) => {
  const dot = handler.lastIndexOf('.');
  const file = handler.slice(0, dot);
  return toEntryPath(file, { production: true, dir });
};

const pluginToInput = (plugin: string, dir: string, localPath?: string) =>
  isInternal(plugin)
    ? toEntryPath(toAbsolute(plugin, dir), { production: true })
    : localPath
      ? toEntryPath(plugin, { production: true, dir: toAbsolute(localPath, dir) })
      : toDependency(plugin);

const getFunctionEntries = async (functions: unknown, dir: string, cwd: string) => {
  const entries = [];
  const resolved = await resolveFileVariable(functions, dir);
  for (const group of Array.isArray(resolved) ? resolved : [resolved]) {
    const fns = await resolveFileVariable(group, dir);
    if (!isRecord(fns)) continue;
    for (const name in fns) {
      const fn = await resolveFileVariable(fns[name], dir);
      if (isRecord(fn) && typeof fn.handler === 'string') entries.push(handlerToEntry(fn.handler, cwd));
    }
  }
  return entries;
};

const getInjectEntries = (esbuild: EsbuildConfig | undefined, dir: string) =>
  esbuild && typeof esbuild === 'object'
    ? arrayify(esbuild.inject).map(id => toEntryPath(join(dir, id), { production: true }))
    : [];

export const resolveConfig: ResolveConfig<PluginConfig> = async (config, options) => {
  const functions = await getFunctionEntries(config.functions, options.configFileDir, options.cwd);
  const resolvedPlugins = await resolveFileVariable(config.plugins, options.configFileDir);
  const pluginConfig = isRecord(resolvedPlugins) ? resolvedPlugins : undefined;
  const pluginModules = Array.isArray(resolvedPlugins)
    ? resolvedPlugins
    : pluginConfig && Array.isArray(pluginConfig.modules)
      ? pluginConfig.modules
      : [];
  const localPath = pluginConfig && typeof pluginConfig.localPath === 'string' ? pluginConfig.localPath : undefined;
  const plugins = pluginModules.filter((plugin): plugin is string => typeof plugin === 'string');
  const esbuild = config.custom?.esbuild || config.build?.esbuild ? [toDependency('esbuild', { optional: true })] : [];
  const injectEntries = [
    ...getInjectEntries(config.custom?.esbuild, options.configFileDir),
    ...getInjectEntries(config.build?.esbuild, options.configFileDir),
  ];

  return [
    ...functions,
    ...plugins.map(plugin => pluginToInput(plugin, options.configFileDir, localPath)),
    ...esbuild,
    ...injectEntries,
  ];
};

const args: Args = {
  binaries: ['serverless', 'sls'],
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  args,
  resolveConfig,
};

export default plugin;
