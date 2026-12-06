import type { ParsedArgs } from '../../util/parse-args.ts';
import type { ResolveOptions, RuleSetRule, RuleSetUseItem } from 'webpack';
import compiler from '../../compilers/html.ts';
import type { Args } from '../../types/args.ts';
import type {
  IsPluginEnabled,
  Plugin,
  RegisterCompilers,
  RegisterVisitors,
  ResolveConfig,
} from '../../types/config.ts';
import { type Input, toAlias, toModule, toEntryPath, toDependency } from '../../util/input.ts';
import { extname, isInternal, join } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { getDependenciesFromConfig } from '../babel/index.ts';
import type { BabelConfigObj } from '../babel/types.ts';
import type { SWCConfig } from '../swc/types.ts';
import type { Argv, Env, ProvidePlugin, WebpackConfig } from './types.ts';
import { createRequireContextVisitor } from './visitors/requireContext.ts';
// https://webpack.js.org/configuration/

const title = 'webpack';

const enablers = ['webpack', 'webpack-cli'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['webpack.config.{js,ts,mjs,cjs,mts,cts}'];

const interpretLoaders: Record<string, string[]> = {
  '.ts': ['ts-node', 'sucrase', '@babel/register', 'esbuild-register', '@swc/register'],
  '.cts': ['ts-node'],
};

const hasBabelOptions = (use: RuleSetUseItem) =>
  Boolean(use) &&
  typeof use !== 'string' &&
  'loader' in use &&
  typeof use.loader === 'string' &&
  use.loader === 'babel-loader' &&
  typeof use.options === 'object';

const hasLoaderOptions = (
  use: RuleSetUseItem
): use is Exclude<RuleSetUseItem, string> & { loader: string; options: object } =>
  Boolean(use) &&
  typeof use !== 'string' &&
  'loader' in use &&
  typeof use.loader === 'string' &&
  typeof use.options === 'object';

const info = {
  compiler: '',
  issuer: '',
  realResource: '',
  resource: '',
  resourceQuery: '',
  dependency: '',
  descriptionData: {},
  issuerLayer: '',
};

const resolveRuleSetDependencies = (
  rule: RuleSetRule | undefined | null | false | 0 | '...' | ''
): (string | Input)[] => {
  if (!rule || typeof rule === 'string') return [];
  if (typeof rule.use === 'string') return [rule.use];
  let useItem = rule.use ?? rule.loader ?? rule;
  if (typeof useItem === 'function') useItem = useItem(info);
  if (typeof useItem === 'string' && hasBabelOptions(rule)) {
    return [useItem, ...getDependenciesFromConfig((rule as { options: BabelConfigObj }).options)];
  }
  if (typeof useItem === 'string' && useItem && rule.options && rule.use == null)
    useItem = { loader: useItem, options: rule.options };
  return [useItem].flat().flatMap((item: RuleSetRule | RuleSetUseItem | undefined | null | false | 0) => {
    if (!item) return [];
    if (hasBabelOptions(item)) {
      return [...resolveUseItem(item), ...getDependenciesFromConfig((item as { options: BabelConfigObj }).options)];
    }
    if (typeof item !== 'string' && 'oneOf' in item) return item.oneOf?.flatMap(resolveRuleSetDependencies) ?? [];
    return resolveUseItem(item);
  });
};

const isSwcLoader = (loader: string) =>
  loader === 'builtin:swc-loader' || loader.endsWith('/swc-loader') || loader === 'swc-loader';

export const getSwcPluginSpecifiers = (options: SWCConfig) => {
  const plugins = options.jsc?.experimental?.plugins;
  if (!Array.isArray(plugins)) return [];
  return plugins.flatMap(plugin => {
    if (typeof plugin === 'string') return [plugin];
    if (Array.isArray(plugin) && typeof plugin[0] === 'string') return [plugin[0]];
    return [];
  });
};

const resolveSwcPluginDependencies = (use: RuleSetUseItem) => {
  if (!hasLoaderOptions(use) || !isSwcLoader(use.loader)) return [];
  return getSwcPluginSpecifiers(use.options);
};

const resolveUseItem = (use: RuleSetUseItem) => {
  if (!use) return [];
  if (typeof use === 'string') return [use];
  if ('loader' in use && typeof use.loader === 'string') return [use.loader, ...resolveSwcPluginDependencies(use)];
  return [];
};

export const findWebpackDependenciesFromConfig: ResolveConfig<WebpackConfig> = async (config, options) => {
  const { cwd, isProduction } = options;

  // Projects may use a single config function for both development and production modes, so resolve it twice
  // https://webpack.js.org/configuration/configuration-types/#exporting-a-function
  const passes = typeof config === 'function' ? [false, true] : [isProduction];

  const inputs = new Set<Input>();

  for (const isProduction of passes) {
    const mode = isProduction ? 'production' : 'development';
    const env: Env = { production: isProduction, mode };
    const argv: Argv = { mode };
    const resolvedConfig = typeof config === 'function' ? await config(env, argv) : config;

    for (const opts of [resolvedConfig].flat()) {
      const entries = [];

      for (const loader of opts.module?.rules?.flatMap(resolveRuleSetDependencies) ?? []) {
        inputs.add(typeof loader === 'string' ? toModule(loader.replace(/\?.*/, '')) : loader);
      }

      for (const plugin of opts?.plugins ?? []) {
        if (plugin && plugin.constructor.name === 'ProvidePlugin') {
          const providePluginInstance = plugin as ProvidePlugin;
          if (providePluginInstance.definitions) {
            for (const values of Object.values(providePluginInstance.definitions)) {
              const specifier = typeof values === 'string' ? values : values[0];
              inputs.add(toModule(specifier, { production: isProduction }));
            }
          }
        }
      }

      const entry = typeof opts.entry === 'function' ? await opts.entry() : opts.entry;

      if (typeof entry === 'string') entries.push(entry);
      else if (Array.isArray(entry)) entries.push(...entry);
      else if (typeof entry === 'object') {
        for (const item of Object.values(entry)) {
          if (typeof item === 'string') entries.push(item);
          else if (Array.isArray(item)) entries.push(...item);
          else if (typeof item === 'function') entries.push((item as () => string)());
          else if (item && typeof item === 'object' && 'import' in item) entries.push(...[item.import].flat());
        }
      }

      if (entries.length === 0 && opts.context) entries.push('./src/index');

      const dir = opts.context ? opts.context : cwd;
      for (const entry of entries) {
        if (isInternal(entry) || entry.startsWith('#')) {
          inputs.add(toEntryPath(entry, { production: isProduction, dir }));
        } else {
          inputs.add(toModule(entry, { production: isProduction }));
        }
      }

      // https://webpack.js.org/guides/native-html/
      if (entries.some(entry => entry.endsWith('.html'))) {
        const roots = (opts.resolve?.roots ?? [dir]).map(root => join(root, '*'));
        inputs.add(toAlias('/*', roots, { dir }));
      }

      const processAlias = (aliases: NonNullable<ResolveOptions['alias']>) => {
        const addStar = (value: string) => (value.endsWith('*') ? value : join(value, '*').replace(/\/\*\*$/, '/*'));
        for (const [alias, value] of Object.entries(aliases)) {
          if (!value) continue;
          const prefixes = Array.isArray(value) ? value : [value];
          if (alias.endsWith('$')) {
            inputs.add(toAlias(alias.slice(0, -1), prefixes));
          } else {
            if (alias.length > 1) inputs.add(toAlias(alias, prefixes));
            for (const prefix of prefixes) {
              inputs.add(toAlias(addStar(alias), [addStar(prefix)], { dir: options.configFileDir }));
            }
          }
        }
      };

      if (opts.resolve?.alias) {
        processAlias(opts.resolve.alias);
      }
      if (opts.resolveLoader?.alias) {
        processAlias(opts.resolveLoader.alias);
      }
    }
  }

  return Array.from(inputs);
};

const resolveConfig: ResolveConfig<WebpackConfig> = async (localConfig, options) => {
  const inputs = await findWebpackDependenciesFromConfig(localConfig, options);
  inputs.push(toDependency('webpack-cli', { optional: true }));
  for (const loader of interpretLoaders[extname(options.configFilePath)] ?? []) {
    inputs.push(toDependency(loader, { optional: true }));
  }
  return inputs;
};

const registerVisitors: RegisterVisitors = ({ ctx, registerVisitor }) => {
  registerVisitor(createRequireContextVisitor(ctx));
};

const registerCompilers: RegisterCompilers = ({ registerEntryCompiler }) =>
  registerEntryCompiler({ extension: '.html', compiler });

const isFilterTransitiveDependencies = true;

const args: Args = {
  binaries: ['webpack', 'webpack-dev-server'],
  config: true,
  resolveInputs: (parsed: ParsedArgs) => {
    const inputs: Input[] = [toDependency('webpack-cli')];
    if (parsed._[0] === 'serve') inputs.push(toDependency('webpack-dev-server'));
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  resolveConfig,
  registerCompilers,
  registerVisitors,
  isFilterTransitiveDependencies,
  args,
};

export default plugin;
