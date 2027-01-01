import withSvgr from './with-svgr.mjs';

export default withSvgr({
  experimental: {
    turbo: {
      resolveAlias: {
        canvas: './unused.ts',
      },
    },
  },
  turbopack: {
    resolveAlias: {
      canvas: './lib/empty-module.ts',
    },
  },
});
