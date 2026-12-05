import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule, toDependency, toEntry } from '../../util/input.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { GatsbyActions, GatsbyConfig, GatsbyNode, GatsbyPlugin } from './types.ts';

// https://github.com/gatsbyjs/gatsby/blob/master/docs/docs/reference/gatsby-project-structure.md
// https://github.com/gatsbyjs/gatsby/blob/master/docs/docs/reference/config-files/gatsby-config.md

const title = 'Gatsby';

const enablers = ['gatsby', 'gatsby-cli'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['gatsby-{config,node}.{js,mjs,jsx,ts,tsx}', 'plugins/**/gatsby-node.{js,mjs,jsx,ts,tsx}'];

const production = [
  'gatsby-{browser,ssr}.{js,jsx,ts,tsx}',
  'src/api/**/*.{js,ts}',
  'src/pages/**/*.{js,jsx,ts,tsx}',
  'src/templates/**/*.{js,jsx,ts,tsx}',
  'src/html.{js,jsx,ts,tsx}',
  'plugins/**/gatsby-{browser,ssr}.{js,jsx,ts,tsx}',
];

const getPluginNames = (plugins: unknown): string[] =>
  (Array.isArray(plugins) ? (plugins as GatsbyPlugin[]) : []).flatMap(plugin => {
    if (typeof plugin === 'string') return [plugin];
    if (!plugin || typeof plugin.resolve !== 'string') return [];
    const { plugins: subPlugins, gatsbyRemarkPlugins } = plugin.options ?? {};
    return [plugin.resolve, ...getPluginNames(subPlugins), ...getPluginNames(gatsbyRemarkPlugins)];
  });

const resolveConfig: ResolveConfig<GatsbyConfig | GatsbyNode> = async (localConfig, options) => {
  const { configFileName } = options;

  const entries = production.map(id => toEntry(id, { production: true }));

  if (configFileName.includes('gatsby-config')) {
    const plugins = getPluginNames((localConfig as GatsbyConfig).plugins);
    return [...entries, ...plugins.map(id => toModule(id))];
  }

  if (configFileName.includes('gatsby-node')) {
    const plugins = new Set<string>();
    const actions: GatsbyActions['actions'] = { setBabelPlugin: plugin => plugins.add(plugin.name) };
    const _config = localConfig as GatsbyNode;
    if (typeof _config.onCreateBabelConfig === 'function') {
      _config.onCreateBabelConfig({ actions });
    }
    return [...entries, ...Array.from(plugins, id => toDependency(id))];
  }

  return entries;
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  production,
  resolveConfig,
};

export default plugin;
