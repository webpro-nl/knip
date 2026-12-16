export type Options = {
  parser?: unknown;
  syntax?: unknown;
  stringifier?: unknown;
  plugins?: string[] | [string, unknown][] | Record<string, unknown>;
};

export type PostCSSConfig = Options | ((ctx: Record<string, unknown>) => Options | Promise<Options>);
