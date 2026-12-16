import { Util } from './util';

export async function main() {
  const { Util: Aliased, Mode } = await import('./util');
  const thened = await import('./util').then(({ Util }) => Util.thenUsed());
  const fromNs = await import('./util').then(m => m.Util.nsUsed());
  return Util.staticallyUsed() + Aliased.dynamicallyUsed() + thened + fromNs + Mode.Used;
}
