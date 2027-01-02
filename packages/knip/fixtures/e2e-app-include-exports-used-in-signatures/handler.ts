const token: unique symbol = Symbol('handler');

export interface HandlerResult {
  readonly [token]: true;
}

export function createHandler(): HandlerResult {
  return { [token]: true };
}
