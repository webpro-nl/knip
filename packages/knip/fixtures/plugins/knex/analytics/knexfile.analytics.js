module.exports = {
  client: 'pg',
  migrations: {
    directory: './migrations',
    loadExtensions: ['.js', '.mjs'],
  },
};
