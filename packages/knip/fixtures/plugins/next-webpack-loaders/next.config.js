/** @type {import('next').NextConfig} */
module.exports = {
  serverRuntimeConfig: { use: 'unused-loader' },
  webpack: (config, options) => {
    const fileLoaderRule = config.module.rules.find(rule => rule.test?.test?.('.svg'));
    config.module.rules.push(
      { ...fileLoaderRule, test: /\.svg$/i, resourceQuery: /url/ },
      { test: /\.svg$/i, issuer: fileLoaderRule.issuer, use: ['@svgr/webpack'] },
      { test: /\.md$/, use: [options.defaultLoaders.babel, { loader: 'markdown-loader' }] },
      { test: /\.glsl$/, use: 'raw-loader' },
      { test: /\.ya?ml$/, loader: 'yaml-loader' },
      { test: /\.mp4$/, loader: 'file-loader?name=videos/[name].[ext]' },
      { test: /\.csv$/, use: { loader: './loaders/csv.js' } },
      { test: /\.js$/, use: { loader: 'esbuild-loader', options: { loader: 'jsx' } } },
      { test: /\.png$/, loader: 'next-image-loader' }
    );
    fileLoaderRule.exclude = /\.svg$/i;
    return config;
  },
  publicRuntimeConfig: { use: 'unused-loader' },
};
