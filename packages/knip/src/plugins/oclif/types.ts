type Hook = string | { target: string; identifier?: string };

export type OclifConfig = {
  plugins?: string[];
  devPlugins?: string[];
  hooks?: Record<string, Hook | Hook[]>;
};
