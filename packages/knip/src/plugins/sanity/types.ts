export type SanityCliConfig = {
  app?: {
    entry?: string;
  };
  reactCompiler?: boolean | { transform?: string };
};
