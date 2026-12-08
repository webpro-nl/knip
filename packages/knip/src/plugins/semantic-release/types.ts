export type PluginOptions = {
  preset?: string;
  config?: string;
  execCwd?: string;
  [command: `${string}Cmd`]: string;
};

export type SemanticReleaseConfig = PluginOptions & {
  extends?: string | string[];
  plugins?: (string | [string, PluginOptions])[];
};
