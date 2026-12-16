import { CallOpts } from "encore.dev/api";

type Parameters<T> = T extends (...args: infer P) => unknown ? P : never;
type WithCallOpts<T extends (...args: any) => any> = (
  ...args: [...Parameters<T>, opts?: CallOpts]
) => ReturnType<T>;

import { check as check_handler } from "../../../../monitor/check.js";
type check_Type = WithCallOpts<typeof check_handler>;
declare const check: check_Type;
export { check };


export class Client {
  private constructor();

  readonly check: check_Type;
}

export declare function ref(): Client;
