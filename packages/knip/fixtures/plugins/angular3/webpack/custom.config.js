const NodePolyfillPlugin = require('node-polyfill-webpack-plugin');

module.exports = config => {
  config.plugins.push(new NodePolyfillPlugin());
  return config;
};
