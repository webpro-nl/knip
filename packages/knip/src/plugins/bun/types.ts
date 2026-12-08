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
};
