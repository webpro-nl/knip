/** @internal */
export interface NestedOptions {
  verbose: boolean;
}

export function nestedRun(options?: NestedOptions) {
  return options?.verbose;
}
