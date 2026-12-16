import type { Plugin } from '../../types/config.ts';

// https://vercel.com/docs/functions/og-image-generation

const title = 'Vercel OG';

const enablers = ['next', '@vercel/og'];

const production = [
  '{src/,}pages/api/og.{jsx,tsx}',
  '{src/,}app/api/og/route.{jsx,tsx}',
  // 'api/og.{jsx,tsx}', // TODO maybe add for non-Next.js projects
];

const plugin: Plugin = {
  title,
  enablers,
  production,
};

export default plugin;
