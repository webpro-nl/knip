import compiler from '../../compilers/html.ts';
import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, RegisterCompilers, ResolveConfig } from '../../types/config.ts';
import type { PackageJson } from '../../types/package-json.ts';
import { type Input, toAlias, toEntry, toModule } from '../../util/input.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { ParcelConfig, ParcelManifest } from './types.ts';

// https://parceljs.org/plugin-system/configuration/
// https://parceljs.org/features/targets/#entries
// https://parceljs.org/features/dependency-resolution/#absolute-specifiers

const title = 'Parcel';

const enablers = ['parcel', '@parcel/core'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['.parcelrc', 'package.json'];

const packageJsonPath = (manifest: PackageJson) => manifest;

const commands = new Set(['build', 'serve', 'watch']);

const args: Args = {
  resolveInputs: ({ _ }) => (commands.has(_[0]) ? _.slice(1) : _).map(id => toEntry(id, { production: true })),
};

const resolveConfig: ResolveConfig<ParcelConfig & ParcelManifest> = async (config, options) => {
  if (options.configFileName === 'package.json') {
    const inputs: Input[] = [toAlias('/*', ['./*'], { dir: options.rootCwd })];
    const sources = [config.source, ...Object.values(config.targets ?? {}).map(target => target && target.source)];
    for (const id of sources.flat()) if (typeof id === 'string') inputs.push(toEntry(id, { production: true }));
    return inputs;
  }

  const dependencies: string[] = [];

  if (typeof config.extends === 'string') {
    dependencies.push(config.extends);
  } else if (Array.isArray(config.extends)) {
    dependencies.push(...config.extends);
  }

  const extractPlugins = (plugins: string | string[] | undefined) => {
    if (!plugins) return [];
    return typeof plugins === 'string' ? [plugins] : plugins;
  };

  const extractPluginsFromMap = (pluginMap: Record<string, string | string[]> | undefined) => {
    if (!pluginMap) return [];
    return Object.values(pluginMap).flatMap(extractPlugins);
  };

  if (config.resolvers) dependencies.push(...extractPlugins(config.resolvers));
  if (config.transformers) dependencies.push(...extractPluginsFromMap(config.transformers));
  if (config.bundler) dependencies.push(config.bundler);
  if (config.namers) dependencies.push(...extractPlugins(config.namers));
  if (config.runtimes) dependencies.push(...extractPluginsFromMap(config.runtimes));
  if (config.packagers) dependencies.push(...extractPluginsFromMap(config.packagers));
  if (config.optimizers) dependencies.push(...extractPluginsFromMap(config.optimizers));
  if (config.compressors) dependencies.push(...extractPluginsFromMap(config.compressors));
  if (config.reporters) dependencies.push(...extractPlugins(config.reporters));
  if (config.validators) dependencies.push(...extractPluginsFromMap(config.validators));

  return dependencies.map(id => toModule(id));
};

const registerCompilers: RegisterCompilers = ({ registerEntryCompiler }) =>
  registerEntryCompiler({ extension: '.html', compiler });

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  packageJsonPath,
  args,
  resolveConfig,
  registerCompilers,
};

export default plugin;
