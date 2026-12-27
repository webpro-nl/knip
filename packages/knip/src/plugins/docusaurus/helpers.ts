import type { PluginOptions as Options } from '../../types/config.ts';
import { type Input, toDependency, toEntryPath } from '../../util/input.ts';
import { getPackageNameFromModuleSpecifier } from '../../util/modules.ts';
import type { Manifest } from '../../util/package-json.ts';
import { isAbsolute, toAbsolute } from '../../util/path.ts';
import { findWebpackDependenciesFromConfig } from '../webpack/index.ts';
import type { ConfigItem, ModuleType, PluginOptions, PresetOptions } from './types.ts';

const isLocalPath = (name: string): boolean => name.startsWith('.') || isAbsolute(name);

const FIRST_PARTY_MODULES = new Set([
  'content-docs',
  'content-blog',
  'content-pages',
  'debug',
  'sitemap',
  'svgr',
  'rsdoctor',
  'pwa',
  'client-redirects',
  'ideal-image',
  'google-analytics',
  'google-gtag',
  'google-tag-manager',
  'classic',
  'live-codeblock',
  'search-algolia',
  'mermaid',
]);

export const CORE_CLIENT_API = [
  'BrowserOnly',
  'ComponentCreator',
  'constants',
  'ErrorBoundary',
  'ExecutionEnvironment',
  'Head',
  'Interpolate',
  'isInternalUrl',
  'Link',
  'Noop',
  'renderRoutes',
  'router',
  'Translate',
  'useBaseUrl',
  'useBrokenLinks',
  'useDocusaurusContext',
  'useGlobalData',
  'useIsBrowser',
  'useIsomorphicLayoutEffect',
  'useRouteContext',
];

// https://github.com/facebook/docusaurus/blob/v3.10.2/packages/docusaurus/src/server/plugins/moduleShorthand.ts
const getNamePatterns = (name: string, type: ModuleType) => {
  if (!name.startsWith('@')) return [name, `@docusaurus/${type}-${name}`, `docusaurus-${type}-${name}`];
  const index = name.indexOf('/');
  if (index === -1) return [`${name}/docusaurus-${type}`];
  return [name, `${name.slice(0, index)}/docusaurus-${type}-${name.slice(index + 1)}`];
};

const resolveModuleName = (name: string, type: ModuleType, manifest: Manifest): string => {
  for (const pattern of getNamePatterns(name, type)) {
    const packageName = getPackageNameFromModuleSpecifier(pattern);
    if (packageName && manifest.allDependencies.has(packageName)) return pattern;
  }

  // If it's already a full package name, return it
  if (name.includes(`${type}-`)) return name;

  if (!name.startsWith('@')) {
    const prefix = FIRST_PARTY_MODULES.has(name) ? '@docusaurus/' : 'docusaurus-';
    return `${prefix}${type}-${name}`;
  }

  const [scope, ...rest] = name.split('/');
  const baseName = rest.length ? `-${rest.join('/')}` : '';
  return `${scope}/docusaurus-${type}${baseName}`;
};

const resolveSidebarPath = (config: PresetOptions | PluginOptions): string | undefined => {
  const path = config?.sidebarPath ?? (config as PresetOptions)?.docs?.sidebarPath;
  return typeof path === 'string' ? path : undefined;
};

const resolveArrayConfig = (
  [name, config]: [string, unknown],
  type: ModuleType,
  { configFileDir, manifest }: Options,
  siteDir: string
) => {
  if (typeof name !== 'string') return [];

  const sidebarPath = type !== 'theme' ? resolveSidebarPath(config as PresetOptions | PluginOptions) : undefined;
  const sidebar = sidebarPath ? [toEntryPath(sidebarPath, { production: true, dir: siteDir })] : [];

  if (isLocalPath(name)) return [toEntryPath(toAbsolute(name, configFileDir), { production: true }), ...sidebar];

  return [toDependency(resolveModuleName(name, type, manifest), { production: type !== 'plugin' }), ...sidebar];
};

export const resolveConfigItems = async (items: ConfigItem[], type: ModuleType, options: Options, siteDir: string) => {
  const inputs = new Set<Input>();

  for (let item of items) {
    if (typeof item === 'function') item = item();

    if (!item) continue;

    if (typeof item === 'string') {
      if (isLocalPath(item)) inputs.add(toEntryPath(toAbsolute(item, options.configFileDir), { production: true }));
      else inputs.add(toDependency(resolveModuleName(item, type, options.manifest), { production: type !== 'plugin' }));
    } else if (Array.isArray(item)) {
      for (const input of resolveArrayConfig(item, type, options, siteDir)) inputs.add(input);
    } else if (typeof item.configureWebpack === 'function') {
      const utils = { getStyleLoaders: () => [], getJSLoader: () => null };
      const config = item.configureWebpack({}, false, utils);
      for (const input of await findWebpackDependenciesFromConfig(config, options)) inputs.add(input);
    } else if (typeof item.configurePostCss === 'function') {
      // ignore
    }
  }

  return inputs;
};
