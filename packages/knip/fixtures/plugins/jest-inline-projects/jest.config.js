module.exports = {
  projects: [
    {
      displayName: 'unit',
      testMatch: ['<rootDir>/src/**/*.test.js'],
    },
    {
      displayName: 'integration',
      testMatch: ['<rootDir>/test/**/*.int-spec.js'],
    },
  ],
};
