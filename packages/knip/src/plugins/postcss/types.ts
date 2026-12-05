export type PostCSSConfig = {
  parser?: unknown;
  syntax?: unknown;
  stringifier?: unknown;
  plugins?: string[] | [string, unknown][] | Record<string, unknown>;
};
