import type { IsLoadConfig, Plugin, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { findImportedCallArg, findProperty } from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { type Input, toEntryPath, toEntry } from '../../util/input.ts';
import { toAbsolute } from '../../util/path.ts';
import { getViteRoot } from '../vite/helpers.ts';
import type { TanStackRouterConfig } from './types.ts';

// https://tanstack.com/router/latest/docs/framework/react/routing/file-based-routing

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

const toInputs = (config: TanStackRouterConfig, dir: string): Input[] => [
  config.generatedRouteTree
    ? toEntryPath(toAbsolute(config.generatedRouteTree, dir), { production: true })
    : toEntry(defaultRouteTree, { production: true, dir }),
  ...routerEntries.map(id => toEntry(id, { production: true })),
];

const resolveConfig: ResolveConfig<TanStackRouterConfig> = async (localConfig, options) =>
  toInputs(localConfig, options.configFileDir);

const isViteConfig = (configFileName: string) => configFileName.startsWith('vite.config.');

const isLoadConfig: IsLoadConfig = ({ configFileName }) => !isViteConfig(configFileName);

const resolveFromAST: ResolveFromAST = (program, options) => {
  if (!isViteConfig(options.configFileName)) return [];
  const pluginOptions = findImportedCallArg(program, '@tanstack/router-plugin/vite');
  const generatedRouteTree = getStringValue(findProperty(pluginOptions, 'generatedRouteTree'));
  return toInputs({ generatedRouteTree }, getViteRoot(program, options.configFileDir));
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
