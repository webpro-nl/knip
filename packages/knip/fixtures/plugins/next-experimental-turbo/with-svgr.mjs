/** @param {import('next').NextConfig} config */
export default config => ({
  ...config,
  experimental: {
    ...config.experimental,
    turbo: {
      ...config.experimental?.turbo,
      rules: { '*.svg': { loaders: ['@svgr/webpack'], as: '*.js' } },
    },
  },
});
