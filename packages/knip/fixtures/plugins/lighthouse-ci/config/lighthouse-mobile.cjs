module.exports = {
  ci: {
    collect: {
      puppeteerScript: './scripts/login.cjs',
      url: ['http://localhost:4173/account'],
    },
  },
};
