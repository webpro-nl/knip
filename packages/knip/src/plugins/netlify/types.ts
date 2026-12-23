type BuildConfig = {
  base?: string;
  command?: string;
  edge_functions?: string;
  functions?: string;
};

type ServerConfig = {
  includedFiles?: string[];
};

export type FunctionsConfig = {
  directory?: string;
  external_node_modules?: string[];
  included_files?: string[];
};

type PluginConfig = {
  package: string;
};

type ContextConfig = {
  command?: string;
  plugins?: PluginConfig[];
};

export type NetlifyConfig = {
  build?: BuildConfig;
  context?: Record<string, ContextConfig>;
  dev?: {
    command?: string;
  };
  functions?: FunctionsConfig;
  plugins?: PluginConfig[];
  server?: ServerConfig;
};
