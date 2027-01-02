export type CommitLintConfig = {
  extends?: string | string[];
  plugins?: string[];
  formatter?: string;
  parserPreset?: string | ParserPreset | Promise<ParserPreset | null> | null;
};

type ParserPreset = {
  name?: string;
  path?: string;
  parserOpts?: unknown;
};
