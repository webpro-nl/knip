type Target = string | { target: string; identifier?: string };

export type OclifConfig = {
  plugins?: string[];
  devPlugins?: string[];
  hooks?: Record<string, Target | Target[]>;
  helpClass?: Target;
};
