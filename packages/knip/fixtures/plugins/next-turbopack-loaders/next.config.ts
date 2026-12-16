import type { NextConfig } from 'next';

const unrelated = {
  loader: 'unused-loader',
  loaders: ['unused-loader'],
  resolveAlias: { unused: './unused.ts' },
  images: { loaderFile: './unused.ts' },
  cacheHandler: './unused.ts',
  cacheHandlers: { unused: './unused.ts' },
};

export default {
  images: {
    loader: 'custom',
    loaderFile: './app/[locale]/image-loader.ts',
  },
  cacheHandler: './cache/incremental.ts',
  cacheHandlers: {
    remote: './cache/remote.ts',
  },
  turbopack: {
    resolveAlias: {
      canvas: './empty-module.ts',
      telemetry: { browser: './browser.ts' },
      adapters: ['./adapter.ts'],
      'next-intl/config': ['./i18n/request', './src/i18n/request'],
      pino: 'pino/browser',
      'next-mdx-import-source-file': '@vercel/turbopack-next/mdx-import-source',
      'private-next-root-dir/*': './*',
      'lodash/*': 'lodash-es/*',
    },
    rules: {
      '*.css': { loaders: ['@tailwindcss/webpack'], as: '*.css' },
      '*.svg': { loaders: [{ loader: '@svgr/webpack', options: { icon: true } }], as: '*.js' },
      '*.md': [
        { condition: 'browser', loaders: ['raw-loader'], as: '*.js' },
        { condition: { not: 'browser' }, loaders: [{ loader: './loaders/server.cjs' }], as: '*.js' },
      ],
      '*.csv': ['csv-loader', { loader: 'string-replace-loader', options: { search: 'fruit', replace: 'apple' } }],
    },
  },
} satisfies NextConfig;
