import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toConfig, toModule, toEntry } from '../../util/input.ts';
import { toAbsolute } from '../../util/path.ts';
import { resolveConfig as resolveRspackConfig } from '../rspack/index.ts';
import { getSwcPluginSpecifiers } from '../webpack/index.ts';
import { getRspack, getRspackConfigHelpers } from './helpers.ts';
import type { AliasChain, RsbuildConfig, RsbuildConfigOrFn, RspackBaseConfig } from './types.ts';

// https://rsbuild.rs/config/
// https://github.com/web-infra-dev/rsbuild/blob/v2.3.10/packages/core/src/cli/commands.ts

const title = 'Rsbuild';

const enablers = ['@rsbuild/core'];

const config = ['rsbuild*.config.{mjs,ts,js,cjs,mts,cts}'];

// https://rsbuild.rs/guide/configuration/rsbuild#export-function
export const configParams = [
  { env: 'development', command: 'dev', envMode: 'development' },
  { env: 'production', command: 'build', envMode: 'production' },
];

const getConfigs = async (configOrFn: RsbuildConfigOrFn) => {
  if (typeof configOrFn !== 'function') return [configOrFn];
  const configs: RsbuildConfig[] = [];
  for (const params of configParams) configs.push(await configOrFn(params));
  return configs;
};

const getAliases = (chain: AliasChain) => {
  const aliases: Record<string, string[]> = {};
  for (const item of [chain].flat()) {
    if (typeof item === 'function') continue;
    for (const key in item) {
      const targets = arrayify(item[key]);
      if (targets.length > 0) aliases[key] = targets;
    }
  }
  return aliases;
};

export const resolveConfig: ResolveConfig<RsbuildConfigOrFn> = async (configOrFn, options) => {
  const inputs: Input[] = [];
  let entries = new Set<string>();

  const checkSource = (source: RsbuildConfig['source']) => {
    if (source?.entry) {
      for (const entry of Object.values(source.entry)) {
        if (typeof entry === 'string') entries.add(entry);
        else if (Array.isArray(entry)) for (const e of entry) entries.add(e);
        else {
          if (typeof entry.import === 'string') entries.add(entry.import);
          else if (Array.isArray(entry.import)) for (const e of entry.import) entries.add(e);
        }
      }
    }

    if (source?.preEntry) {
      const entry = source.preEntry;
      if (typeof entry === 'string') entries.add(entry);
      else if (Array.isArray(entry)) for (const e of entry) entries.add(e);
    }
  };

  const checkConfig = async (localConfig: RsbuildConfig, config: RsbuildConfig) => {
    checkSource(localConfig.source);

    const alias = localConfig.resolve?.alias;
    if (alias) {
      for (const input of await resolveRspackConfig({ resolve: { alias: getAliases(alias) } }, options)) {
        inputs.push(input);
      }
    }

    const swc = localConfig.tools?.swc;
    if (swc && typeof swc === 'object') {
      for (const specifier of getSwcPluginSpecifiers(swc)) inputs.push(toModule(specifier));
    }

    if (!localConfig.tools?.rspack) return;
    const target = localConfig.output?.target ?? config.output?.target ?? 'web';
    const mode = localConfig.mode ?? config.mode;
    const passes = mode ? [mode === 'production'] : options.isProduction ? [true] : [false, true];

    for (const rspack of [localConfig.tools.rspack].flat()) {
      for (const isProduction of typeof rspack === 'function' ? passes : [options.isProduction]) {
        const baseConfig: RspackBaseConfig = {
          mode: mode ?? (isProduction ? 'production' : 'development'),
          entry: {},
          output: {},
          resolve: { alias: {} },
          module: { rules: [] },
          plugins: [],
        };
        const utils = {
          env: process.env.NODE_ENV ?? '',
          isDev: baseConfig.mode === 'development',
          isProd: baseConfig.mode === 'production',
          target,
          isServer: target === 'node',
          isWebWorker: target === 'web-worker',
          get rspack() {
            return getRspack(options.configFilePath);
          },
          ...getRspackConfigHelpers(baseConfig),
        };
        const resolvedConfig = typeof rspack === 'function' ? await rspack(baseConfig, utils) : rspack;
        const resolvedInputs = await resolveRspackConfig(resolvedConfig ?? baseConfig, {
          ...options,
          isProduction: options.isProduction || isProduction,
        });
        for (const input of resolvedInputs) inputs.push(input);
      }
    }
  };

  // Entries resolve from `root`, which resolves from the working directory
  // https://github.com/web-infra-dev/rsbuild/blob/v2.3.10/packages/core/src/createContext.ts#L197-L199
  const entriesByRoot = new Map<string | undefined, Set<string>>();
  for (const config of await getConfigs(configOrFn)) {
    const root = config.root ? toAbsolute(config.root, options.cwd) : undefined;
    entries = entriesByRoot.get(root) ?? new Set();
    entriesByRoot.set(root, entries);

    await checkConfig(config, config);

    if (config.environments) {
      for (const environment of Object.values(config.environments)) {
        await checkConfig(environment, config);
      }
    }
  }

  for (const [dir, items] of entriesByRoot) {
    for (const entry of items) inputs.push(toEntry(entry, dir ? { production: true, dir } : { production: true }));
  }
  return inputs;
};

// `--config` resolves from `--root`, like the entries in it
const args: Args = {
  string: ['config', 'root'],
  alias: { config: ['c'], root: ['r'] },
  resolveInputs: (parsed, { cwd }) =>
    typeof parsed.config === 'string' && !parsed.root ? [toConfig('rsbuild', parsed.config, { dir: cwd })] : [],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
