export interface Fruit {
  name: string;
}

export interface BasketOptions {
  size: number;
}

export interface Seed {
  weight: number;
}

export const pickFruit = (): Fruit => ({ name: 'apple' });

export const fillBasket = (options: BasketOptions) => options.size;

export const plantSeed = (seed: Seed) => seed.weight;
