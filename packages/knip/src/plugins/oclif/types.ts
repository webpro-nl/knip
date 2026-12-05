export type OclifConfig = {
  plugins?: string[];
  devPlugins?: string[];
  hooks?: Record<string, string | string[]>;
};
