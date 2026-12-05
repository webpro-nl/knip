export type PluginOptions = {
  preset?: string;
  config?: string;
};

export type SemanticReleaseConfig = PluginOptions & {
  extends?: string | string[];
  plugins?: (string | [string, PluginOptions])[];
};
