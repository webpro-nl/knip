export type UnbuildEntry = {
  input: string;
  builder?: string;
  outDir?: string;
  pattern?: string | string[];
  globOptions?: { ignore?: string | string[] };
};

type UnbuildConfigObject = Partial<{
  name: string;
  entries: (string | UnbuildEntry)[];
  outDir: string;
  declaration: boolean;
  rollup: Record<string, unknown>;
}>;

export type UnbuildConfig = UnbuildConfigObject | UnbuildConfigObject[];
