module.exports = {
  execCwd: 'docs',
  plugins: [
    '@semantic-release/commit-analyzer',
    '@semantic-release/release-notes-generator',
    ['@semantic-release/exec', { publishCmd: 'node publish.js', cmd: 'node log-step.js' }],
  ],
};
