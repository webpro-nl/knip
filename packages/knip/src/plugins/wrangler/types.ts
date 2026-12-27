type WranglerEnvironment = {
  main?: string;
  build?: {
    command?: string;
    cwd?: string;
  };
};

export type WranglerConfig = WranglerEnvironment & {
  env?: Record<string, WranglerEnvironment>;
};
