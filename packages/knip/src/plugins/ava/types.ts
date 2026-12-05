type Config = {
  files?: string[];
  require?: string[];
  nodeArguments?: string[];
  extensions?: string[];
  typescript?: { rewritePaths?: Record<string, string>; compile?: false | 'tsc' };
};

export type AvaConfig = Config | (() => Config);
