import * as herbs from './herbs.ts';
import * as spices from './spices.ts';

export const kitchen = new Proxy({ herbs, pantry: { shelf: { spices } } }, {});

export const loadGrains = async () => {
  const grains = await import('./grains.ts');
  return { grains };
};
