module.exports = {
  extends: ['semantic-release-monorepo', 'semantic-release-config-gitmoji'],
  preset: 'conventionalCommits',
  plugins: [
    '@semantic-release/commit-analyzer',
    ['@semantic-release/release-notes-generator', { config: 'conventional-changelog-gitmoji-config' }],
  ],
};
