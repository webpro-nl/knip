type ScriptConfig = {
  engines?: Record<string, unknown>;
  plugins?: Record<string, unknown>;
  processor?: string;
  environments?: Record<string, { engines?: Record<string, unknown>; plugins?: Record<string, unknown> } | undefined>;
};

export type ArtilleryScript = {
  config?: ScriptConfig;
};
