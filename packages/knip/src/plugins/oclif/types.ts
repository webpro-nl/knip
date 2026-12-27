type Hook = string | { target: string; identifier?: string };

type Commands = { strategy?: 'pattern' | 'explicit' | 'single'; target: string };

export type OclifConfig = {
  commands?: string | Commands;
  plugins?: string[];
  devPlugins?: string[];
  hooks?: Record<string, Hook | Hook[]>;
};
