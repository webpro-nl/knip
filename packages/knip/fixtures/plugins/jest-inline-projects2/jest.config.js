module.exports = {
  rootDir: './app',
  setupFiles: ['./setup.js'],
  projects: [
    {
      displayName: 'integration',
      testMatch: ['<rootDir>/test/*.int-spec.js'],
    },
    {
      displayName: 'api',
      rootDir: 'packages/api',
      setupFiles: ['./setup.js'],
      setupFilesAfterEnv: ['<rootDir>/after-env.js'],
      testMatch: ['**/*.int-spec.js'],
    },
    {
      displayName: 'lint',
      runner: 'jest-runner-eslint',
      testMatch: ['<rootDir>/**/*.js'],
    },
    {
      displayName: 'components',
      testMatch: ['<rootDir>/e2e/*.e2e.js', '!**/a11y.e2e.js'],
    },
    {
      displayName: 'accessibility',
      testMatch: ['<rootDir>/e2e/a11y.e2e.js'],
    },
  ],
};
