module.exports = {
  prepareCmd: 'node scripts/bump-version.js ${nextRelease.version}',
  successCmd: 'semver ${nextRelease.version}',
  plugins: ['@semantic-release/commit-analyzer', '@semantic-release/release-notes-generator', '@semantic-release/exec'],
};
