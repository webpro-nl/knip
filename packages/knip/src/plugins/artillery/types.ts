type Plugins = Record<string, { scope?: string } | undefined>;

type ScriptConfig = {
  engines?: Record<string, unknown>;
  plugins?: Plugins;
  pluginsScope?: string;
  processor?: string;
  environments?: Record<string, { engines?: Record<string, unknown>; plugins?: Plugins } | undefined>;
};

export type ArtilleryScript = {
  config?: ScriptConfig;
  scenarios?: ({ engine?: string } | undefined)[];
};
