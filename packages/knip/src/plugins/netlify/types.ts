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

export type NetlifyConfig = {
  build?: BuildConfig;
  context?: Record<string, BuildConfig>;
  dev?: {
    command?: string;
  };
  functions?: FunctionsConfig;
  plugins?: {
    package: string;
  }[];
  server?: ServerConfig;
};
