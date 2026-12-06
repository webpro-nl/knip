const path = require('node:path');

module.exports = [
  {
    context: path.join(__dirname, 'site'),
    entry: './index.html',
  },
  {
    entry: { admin: './admin/index.html' },
    resolve: { roots: [path.join(__dirname, 'static')] },
  },
];
