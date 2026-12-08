module.exports = {
  branches: ['main'],
  plugins: [['@semantic-release/exec', { execCwd: 'scripts', publishCmd: 'node publish-docs.js' }]],
};
