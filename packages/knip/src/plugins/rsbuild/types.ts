import type { Configuration, ModuleOptions } from 'webpack';
import type { SWCConfig } from '../swc/types.ts';

type EntryDescription = Record<string, unknown>;

type Entry = Record<string, string | string[] | (EntryDescription & { html?: boolean })>;

type Rules = NonNullable<ModuleOptions['rules']>;

type Plugins = NonNullable<Configuration['plugins']>;

export type RspackBaseConfig = Configuration & { module: { rules: Rules }; plugins: Plugins };

export type RspackConfigHelpers = {
  rspack: any;
  addRules: (rules: Rules[number] | Rules) => void;
  appendRules: (rules: Rules[number] | Rules) => void;
  prependPlugins: (plugins: Plugins[number] | Plugins) => void;
  appendPlugins: (plugins: Plugins[number] | Plugins) => void;
  removePlugin: (name: string) => void;
  mergeConfig: (...configs: (Configuration | Configuration[] | false)[]) => Configuration;
};

type RspackConfigUtils = RspackConfigHelpers & {
  env: string;
  isDev: boolean;
  isProd: boolean;
  target: 'web' | 'node' | 'web-worker';
  isServer: boolean;
  isWebWorker: boolean;
};

type RspackConfig =
  | Configuration
  | ((config: Configuration, utils: RspackConfigUtils) => Configuration | void | Promise<Configuration | void>);

type AliasObject = Record<string, string | false | (string | false)[]>;

type Alias = AliasObject | ((aliases: AliasObject) => AliasObject | void);

export type AliasChain = Alias | Alias[];

export type RsbuildConfig = {
  root?: string;
  plugins?: unknown[];
  mode?: 'development' | 'production' | 'none';
  output?: { target?: RspackConfigUtils['target'] };
  resolve?: { alias?: AliasChain };
  source?: { entry?: Entry; preEntry?: string | string[] };
  tools?: {
    rspack?: RspackConfig | RspackConfig[];
    swc?: SWCConfig | ((config: SWCConfig) => SWCConfig | void);
  };
  environments?: {
    [k: string]: Omit<RsbuildConfig, 'environments' | 'root'>;
  };
};

export type ConfigParams = { env: string; command: string; envMode: string };

export type RsbuildConfigOrFn = RsbuildConfig | ((params: ConfigParams) => RsbuildConfig | Promise<RsbuildConfig>);
