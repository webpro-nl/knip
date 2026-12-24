export type StrykerConfig = {
  testRunner?: string;
  checkers?: string[];
  plugins?: string[];
  vitest?: {
    configFile?: string;
  };
  jest?: {
    configFile?: string;
  };
};
