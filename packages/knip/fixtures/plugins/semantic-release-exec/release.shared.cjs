module.exports = {
  prepareCmd: 'node scripts/bump-version.js ${nextRelease.version}',
  successCmd: 'release-notifier --channel releases',
  plugins: ['@semantic-release/commit-analyzer', '@semantic-release/release-notes-generator', '@semantic-release/exec'],
};
