module.exports = {
  verifyConditions: '@semantic-release/apm',
  analyzeCommits: { preset: 'jshint' },
  prepare: [{ path: '@semantic-release/exec', cmd: 'node scripts/prepare.cjs' }, false],
  publish: [['semantic-release-vsce', {}], { path: 'semantic-release-docker' }],
  success: null,
};
