import { defineLiveCollection } from 'astro:content';

export const collections = {
  products: defineLiveCollection({ loader: { name: 'products', loadCollection: async () => ({ entries: [] }), loadEntry: async () => undefined } }),
};
