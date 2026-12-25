module.exports = {
  verifyConditions: '@semantic-release/apm',
  analyzeCommits: { preset: 'angular' },
  prepare: ['@semantic-release/apm', { path: '@semantic-release/exec', cmd: 'echo' }, false],
  publish: [['semantic-release-vsce', {}], { path: 'semantic-release-docker' }],
  success: null,
};
