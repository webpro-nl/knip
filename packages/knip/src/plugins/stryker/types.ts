export type StrykerConfig = {
  testRunner?: string;
  checkers?: string[];
  plugins?: string[];
  appendPlugins?: string[];
  vitest?: {
    configFile?: string;
  };
  jest?: {
    configFile?: string;
  };
};
