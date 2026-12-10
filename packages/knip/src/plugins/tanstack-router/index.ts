import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toEntryPath, toEntry } from '../../util/input.ts';
import { toAbsolute } from '../../util/path.ts';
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

const config = ['tsr.config.json'];

const routerEntries = ['src/{router,start,client,server}.{js,jsx,ts,tsx}'];

const production = ['src/routeTree.gen.{ts,js}', ...routerEntries];

const resolveConfig: ResolveConfig<TanStackRouterConfig> = async (localConfig, options) => {
  const { configFileDir } = options;

  const generatedRouteTree = localConfig.generatedRouteTree ?? './src/routeTree.gen.ts';
  const routeTreePath = toAbsolute(generatedRouteTree, configFileDir);

  const inputs = [
    toEntryPath(routeTreePath, { production: true }),
    ...routerEntries.map(id => toEntry(id, { production: true })),
  ];

  if (typeof localConfig.virtualRouteConfig === 'string') {
    inputs.push(toEntryPath(toAbsolute(localConfig.virtualRouteConfig, configFileDir)));
  }

  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  production,
  resolveConfig,
};

export default plugin;
