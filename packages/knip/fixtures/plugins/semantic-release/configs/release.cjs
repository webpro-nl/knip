module.exports = {
  plugins: [
    ['@semantic-release/release-notes-generator', { config: './changelog.cjs' }],
    ['@semantic-release/exec', { prepareCmd: 'node scripts/bump-version.js ${nextRelease.version}' }],
  ],
};
