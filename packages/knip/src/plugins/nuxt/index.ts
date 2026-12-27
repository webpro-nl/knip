import type { Args } from '../../types/args.ts';
import type { Plugin, RegisterCompilers, Resolve, ResolveConfig } from '../../types/config.ts';
import { isDirectory } from '../../util/fs.ts';
import { _syncGlob } from '../../util/glob.ts';
import type { Input } from '../../util/input.ts';
import { toAlias, toConfig, toModule, toEntryPath, toDependency, toEntry, toIgnore } from '../../util/input.ts';
import { loadTSConfig } from '../../util/load-tsconfig.ts';
import { isInternal, join, toAbsolute, toPosix } from '../../util/path.ts';
import {
  buildAutoImportMap,
  collectLocalImportPaths,
  createAutoImportMaps,
  createTsCompiler,
  createVueCompiler,
  readAndParseFile,
} from '../_vue/auto-import.ts';
import type { NuxtConfig } from './types.ts';

const title = 'Nuxt';

const enablers = ['nuxt', 'nuxt-nightly'];

const config = ['nuxt.config.{js,cjs,mjs,ts,cts,mts}'];

// Nuxt scans these with `nuxt.options.extensions` (all JS/TS variants by default)
const scriptExt = '{js,mjs,cjs,jsx,ts,mts,cts,tsx}';

const entry = [`app.config.${scriptExt}`, '**/*.d.vue.ts'];

const app = ['app.{vue,jsx,tsx}', 'error.{vue,jsx,tsx}', 'router.options.ts'];
const layout = (dir = 'layouts') => join(dir, '**/*.{vue,jsx,tsx}');
const middleware = (dir = 'middleware') => [join(dir, `*.${scriptExt}`), join(dir, `*/index.${scriptExt}`)];
const pages = (dir = 'pages') => join(dir, '**/*.{vue,jsx,tsx}');
const plugins = (dir = 'plugins') => [join(dir, `*.${scriptExt}`), join(dir, `*/index.${scriptExt}`)];
const modules = 'modules/**/*.{ts,vue}';
const server = ['api/**/*.ts', 'middleware/**/*.ts', 'plugins/**/*.ts', 'routes/**/*.ts', 'tasks/**/*.ts'];

const production: string[] = [
  ...app,
  layout(),
  ...middleware(),
  pages(),
  ...plugins(),
  modules,
  ...server.map(id => join('server', id)),
];

const setup = async () => {
  if (globalThis && !('defineNuxtConfig' in globalThis)) {
    Object.defineProperty(globalThis, 'defineNuxtConfig', {
      value: (id: any) => id,
      writable: true,
      configurable: true,
    });
  }
};

const resolve: Resolve = () => [
  toIgnore('^#build/', 'unresolved'),
  toIgnore('#components', 'unresolved'),
  toIgnore('#imports', 'unresolved'),
  toIgnore('^#internal/', 'unresolved'),
  toIgnore('#spa-template', 'unresolved'),
];

// Nuxt aliases are unavailable until `nuxt prepare` generates `.nuxt/tsconfig.json`.
export const resolveAlias = (specifier: string, srcDir: string, rootDir: string) => {
  if (specifier.startsWith('~~/') || specifier.startsWith('@@/')) return join(rootDir, specifier.slice(3));
  if (specifier.startsWith('~/') || specifier.startsWith('@/')) return join(srcDir, specifier.slice(2));
  return specifier;
};

// Layers from these sources are downloaded by c12, they are not dependencies
const remoteSourcePrefixes = ['gh:', 'github:', 'gitlab:', 'bitbucket:', 'https://', 'http://'];

const toLayerSource = (layer: unknown): unknown => {
  if (typeof layer === 'string') return layer;
  if (Array.isArray(layer)) return layer[0];
  if (layer && typeof layer === 'object' && 'source' in layer) return layer.source;
};

const toLayerSources = (extend: NuxtConfig['extends']) => {
  const sources: string[] = [];
  if (!extend) return sources;
  for (const layer of Array.isArray(extend) ? extend : [extend]) {
    const source = toLayerSource(layer);
    if (typeof source === 'string') sources.push(source);
  }
  return sources;
};

// https://github.com/unjs/c12/blob/49ef83ce30492e512b88326c8cacc8d06a8ba8ec/src/loader.ts#L426-L435
const toEnvConfigs = (config: NuxtConfig) => {
  const configs: [NuxtConfig | undefined, boolean][] = [
    [config, true],
    [config.$production, true],
    [config.$development, false],
    [config.$test, false],
  ];
  for (const name in config.$env) configs.push([config.$env[name], name !== 'development' && name !== 'test']);
  return configs;
};

const addAppEntries = (inputs: Input[], srcDir: string, serverDir: string, config: NuxtConfig, dir: string) => {
  for (const id of entry) inputs.push(toEntry(join(srcDir, id)));
  for (const id of app) inputs.push(toEntry(join(srcDir, id), { production: true }));
  inputs.push(toEntry(join(srcDir, layout(config.dir?.layouts)), { production: true }));
  for (const id of middleware(config.dir?.middleware)) inputs.push(toEntry(join(srcDir, id), { production: true }));
  inputs.push(toEntry(join(srcDir, pages(config.dir?.pages)), { production: true }));
  for (const id of plugins(config.dir?.plugins)) inputs.push(toEntry(join(srcDir, id), { production: true }));
  inputs.push(toEntry(join(srcDir, 'components/global/**/*.{vue,jsx,tsx}'), { production: true }));
  for (const id of server) inputs.push(toEntry(join(serverDir, id), { production: true }));
  inputs.push(toEntry(join(dir, modules), { production: true }));
  if (config.css)
    for (const id of config.css) inputs.push(toEntryPath(resolveAlias(id, srcDir, dir), { production: true }));
};

const findLayerConfigs = (cwd: string) => _syncGlob({ cwd, patterns: [`layers/*/${config.at(0)}`] });

const definitionFiles = [
  '.nuxt/imports.d.ts',
  '.nuxt/components.d.ts',
  '.nuxt/types/components.d.ts',
  '.nuxt/types/nitro-routes.d.ts',
  '.nuxt/types/nitro-imports.d.ts',
  '.nuxt/types/server-imports.d.ts',
];

const registerCompilers: RegisterCompilers = async ({ cwd, hasDependency, registerCompiler }) => {
  if (hasDependency('nuxt') || hasDependency('nuxt-nightly') || isDirectory(cwd, '.nuxt')) {
    const paths = definitionFiles.map(file => join(cwd, file));
    const maps = createAutoImportMaps();

    for (const path of paths) {
      buildAutoImportMap(path, readAndParseFile(path), maps, path.endsWith('components.d.ts'));
    }

    registerCompiler({ extension: '.vue', compiler: createVueCompiler(maps, cwd) });
    registerCompiler({ extension: '.ts', compiler: createTsCompiler(maps) });
  }
};

const resolveConfig: ResolveConfig<NuxtConfig> = async (localConfig, options) => {
  const { configFileDir: cwd } = options;
  const hasAppDir = isDirectory(cwd, 'app');
  const srcDir = toAbsolute(localConfig.srcDir ?? (hasAppDir ? join(cwd, 'app') : cwd), cwd);
  const serverDir = toAbsolute(toPosix(localConfig.serverDir || 'server'), cwd);
  const inputs: Input[] = [];

  if (localConfig.typescript?.typeCheck) inputs.push(toDependency('vue-tsc', { optional: true }));

  const addModule = (id: string, production: boolean) => {
    const specifier = resolveAlias(id, srcDir, cwd);
    inputs.push(
      isInternal(specifier) ? toEntryPath(specifier, { production }) : toDependency(specifier, { production })
    );
  };

  for (const [config, production] of toEnvConfigs(localConfig)) {
    if (!config) continue;
    for (const id of config.modules ?? []) {
      if (Array.isArray(id) && typeof id[0] === 'string') addModule(id[0], production);
      if (typeof id === 'string') addModule(id, production);
    }

    // Plugins listed in the config are loaded even outside the scanned top level of `plugins`
    for (const id of config.plugins ?? []) {
      const src = typeof id === 'string' ? id : id?.src;
      if (typeof src === 'string') inputs.push(toModule(resolveAlias(src, srcDir, cwd), { dir: cwd, production }));
    }

    for (const { handler } of config.serverHandlers ?? []) {
      if (typeof handler !== 'string') continue;
      const specifier = handler.startsWith('#server/')
        ? join(serverDir, handler.slice(8))
        : resolveAlias(handler, srcDir, cwd);
      inputs.push(toEntryPath(specifier, { production }));
    }
  }

  addAppEntries(inputs, srcDir, serverDir, localConfig, cwd);

  const sharedDir = toAbsolute(localConfig.dir?.shared ?? 'shared', cwd);
  inputs.push(toAlias('#shared', sharedDir));
  inputs.push(toAlias('#shared/*', join(sharedDir, '*'), { dir: cwd }));

  const aliases = localConfig.alias;
  if (aliases) {
    for (const key in aliases) {
      const prefix = resolveAlias(aliases[key], srcDir, cwd);
      inputs.push(toAlias(key, prefix));
      if (prefix.endsWith('/') || isDirectory(prefix)) {
        inputs.push(toAlias(join(key, '*'), join(prefix, '*'), { dir: cwd }));
      }
    }
  }

  for (const source of toLayerSources(localConfig.extends)) {
    if (remoteSourcePrefixes.some(prefix => source.startsWith(prefix))) continue;
    const target = resolveAlias(source, srcDir, cwd);
    if (!isInternal(target)) {
      inputs.push(toDependency(source, { production: true }));
      continue;
    }
    const configs = _syncGlob({ cwd: toAbsolute(target, cwd), patterns: config });
    if (configs.size > 0) for (const cfg of configs) inputs.push(toConfig('nuxt', cfg));
    else inputs.push(toDependency(source));
  }

  for (const layerConfig of findLayerConfigs(cwd)) {
    inputs.push(toConfig('nuxt', layerConfig));
  }

  if (cwd !== options.cwd) return inputs;

  for (const file of _syncGlob({ cwd, patterns: ['.nuxt/module/*.d.ts'] })) {
    const result = readAndParseFile(file);
    for (const p of collectLocalImportPaths(file, result)) inputs.push(toEntryPath(p, { production: true }));
  }

  // In case typescript isn't listed
  const dir = join(cwd, '.nuxt');
  const tsConfig = await loadTSConfig(join(dir, 'tsconfig.json'));
  const paths = tsConfig.compilerOptions?.paths;
  if (paths) {
    for (const key in paths) {
      if (key === '#imports' || key === '#components') continue;
      inputs.push(toAlias(key, paths[key], { dir }));
    }
  }

  return inputs;
};

const args: Args = {
  binaries: ['nuxt', 'nuxi'],
  resolveInputs: parsed => (parsed._[0] === 'typecheck' ? [toDependency('vue-tsc', { optional: true })] : []),
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  production,
  setup,
  resolve,
  resolveConfig,
  registerCompilers,
  args,
};

export default plugin;
