const brand: unique symbol = Symbol('connection');

export type Connection = { readonly [brand]: true };
