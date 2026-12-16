export type PluginOptions = {
  preset?: string;
  config?: string;
  execCwd?: string;
  cmd?: string;
  [command: `${string}Cmd`]: string | undefined;
};

export type SemanticReleaseConfig = PluginOptions & {
  extends?: string | string[];
  plugins?: (string | [string, PluginOptions])[];
};
