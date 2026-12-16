import type { Plugin } from '../../types/config.ts';

// https://expressive-code.com/reference/configuration/

const title = 'Expressive Code';

const enablers = [
  'astro-expressive-code', // Astro integration
  'rehype-expressive-code', // Next.js/rehype integration
  '@astrojs/starlight', // Starlight (has expressive-code built-in)
];

const entry = ['ec.config.{js,mjs,cjs,ts}'];

export default {
  title,
  enablers,
  entry,
} satisfies Plugin;
