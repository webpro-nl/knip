export default {
  files: ['test/integration/*.js'],
  require: ['./test/helpers/setup.js'],
  nodeArguments: ['--import=tsx'],
};
