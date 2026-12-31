type Entry = string[] | Record<string, string>;

type Options = {
  entry?: Entry;
  onSuccess?: string | (() => unknown);
};

type MaybePromise<T> = T | Promise<T>;

export type TsupConfig = Options | Options[] | ((overrideOptions: Options) => MaybePromise<Options | Options[]>);
