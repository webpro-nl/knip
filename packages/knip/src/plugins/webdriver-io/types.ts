export type WebdriverIOConfig = {
  config: {
    specs?: (string | string[])[];
    suites?: Record<string, (string | string[])[]>;
    framework?: string;
    runner?: string | [string, unknown];
    reporters?: unknown[];
    services?: unknown[];
  };
};
