export default {
  pageExtensions: ['tsx'],
  turbopack: {
    rules: { '*.txt': { loaders: ['./loader.cjs'], as: '*.js' } },
  },
};
