const path = require('node:path');

module.exports = {
  entry: './src/app.js',
  resolve: {
    alias: [
      { name: '@ui', alias: path.resolve(__dirname, 'src/shim'), onlyModule: true },
      { name: '@ui', alias: [path.resolve(__dirname, 'overrides'), path.resolve(__dirname, 'src')] },
      { name: 'disabled', alias: false },
    ],
  },
};
