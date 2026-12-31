const path = require('node:path');

module.exports = {
  entry: {
    app: path.join(__dirname, 'src/app.js'),
    plugin: path.join(__dirname, 'dist/plugin.js'),
  },
};
