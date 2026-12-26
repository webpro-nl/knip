import { pickFruit, fetchApi, type Fruit } from '@fixtures/e2e-lib-typed-exports';
export const x: Fruit = pickFruit('apple');
export const r = fetchApi();
x;
r.status;
