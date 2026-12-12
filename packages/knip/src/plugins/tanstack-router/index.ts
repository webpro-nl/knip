import type { IsLoadConfig, Plugin, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { findImportedCallArg, findProperty } from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { type Input, toEntryPath, toEntry } from '../../util/input.ts';
import { join, toAbsolute } from '../../util/path.ts';
import { getViteRoot } from '../vite/helpers.ts';
import type { TanStackRouterConfig } from './types.ts';

// https://tanstack.com/router/latest/docs/framework/react/routing/file-based-routing
// https://tanstack.com/router/latest/docs/framework/react/routing/virtual-file-routes
// https://github.com/TanStack/router/blob/a667296e3afb0ba52f1d8b4ff3762c83628a99ec/packages/router-generator/src/config.ts#L94-L120
// https://github.com/TanStack/router/blob/a667296e3afb0ba52f1d8b4ff3762c83628a99ec/packages/router-plugin/src/core/router-generator-plugin.ts#L93-L94
// https://github.com/TanStack/router/blob/a667296e3afb0ba52f1d8b4ff3762c83628a99ec/packages/router-generator/src/filesystem/virtual/getRouteNodes.ts#L108-L131

const title = 'TanStack Router';

const enablers = [
  '@tanstack/react-router',
  '@tanstack/solid-router',
  '@tanstack/vue-router',
  '@tanstack/svelte-router',
  '@tanstack/router-cli',
  '@tanstack/router-plugin',
  '@tanstack/react-start',
  '@tanstack/solid-start',
];

const config = ['tsr.config.json', 'vite.config.{js,mjs,ts,cjs,mts,cts}'];

const defaultRouteTree = 'src/routeTree.gen.{ts,js}';

const routerEntries = ['src/{router,start,client,server}.{js,jsx,ts,tsx}'];

const production = [defaultRouteTree, ...routerEntries];

const vitePluginSources = ['@tanstack/router-plugin/vite', '@tanstack/router-vite-plugin'];

const toInputs = (generatedRouteTree: string | undefined, dir: string): Input[] => [
  generatedRouteTree
    ? toEntryPath(toAbsolute(generatedRouteTree, dir), { production: true })
    : toEntry(defaultRouteTree, { production: true, dir }),
  ...routerEntries.map(id => toEntry(id, { production: true, dir })),
];

const resolveConfig: ResolveConfig<TanStackRouterConfig> = async (localConfig, options) => {
  const inputs = toInputs(localConfig.generatedRouteTree, options.configFileDir);
  if (typeof localConfig.virtualRouteConfig === 'string') {
    inputs.push(toEntryPath(join(options.configFileDir, localConfig.virtualRouteConfig)));
  }
  return inputs;
};

const isTsrConfig = (configFileName: string) => configFileName.endsWith('.json');

const isLoadConfig: IsLoadConfig = ({ configFileName }) => isTsrConfig(configFileName);

const resolveFromAST: ResolveFromAST = (program, options) => {
  if (isTsrConfig(options.configFileName)) return [];
  const pluginOptions = findImportedCallArg(program, vitePluginSources);
  const generatedRouteTree = getStringValue(findProperty(pluginOptions, 'generatedRouteTree'));
  return toInputs(generatedRouteTree, getViteRoot(program, options.cwd));
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  production,
  isLoadConfig,
  resolveConfig,
  resolveFromAST,
};

export default plugin;
