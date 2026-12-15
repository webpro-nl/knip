import { expectTypeOf, test } from 'vitest';

test('Unit A types', () => {
  expectTypeOf(true).toEqualTypeOf<boolean>();
});
