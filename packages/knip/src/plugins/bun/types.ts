type Specifiers = string | string[];

export type BunfigConfig = {
  preload?: Specifiers;
  serve?: {
    static?: {
      plugins?: Specifiers;
    };
  };
  test?: {
    preload?: Specifiers;
  };
  lint?: {
    plugins?: (string | { name?: string; specifier: string })[];
  };
};
