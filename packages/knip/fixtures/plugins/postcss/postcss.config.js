module.exports = ctx => ({
  parser: ctx.env === 'development' ? 'sugarss' : false,
  stringifier: ctx.env === 'production' ? './stringifier.js' : false,
  plugins: {
    autoprefixer: {},
    cssnano: ctx.env === 'production' ? {} : false,
  },
});
