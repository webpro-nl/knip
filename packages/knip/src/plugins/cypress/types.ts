export interface MultiReportersConfig {
  reporterEnabled?: string | string[];
}

interface CypressTestingTypeConfig {
  specPattern?: string[];
  supportFile?: string;
  reporter?: string;
  reporterOptions?: MultiReportersConfig & { configFile?: string };
}

export interface CypressConfig extends CypressTestingTypeConfig {
  component?: CypressTestingTypeConfig;
  e2e?: CypressTestingTypeConfig;
}
