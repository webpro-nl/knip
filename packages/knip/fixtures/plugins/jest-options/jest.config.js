module.exports = {
  testRunner: 'jasmine2',
  prettierPath: 'prettier-2',
  dependencyExtractor: '<rootDir>/config/dependency-extractor.js',
  haste: { hasteImplModulePath: './config/haste-impl.js' },
  projects: [
    { displayName: 'custom', testRunner: '<rootDir>/config/test-runner.js' },
    {
      displayName: 'circus',
      testRunner: 'jest-circus/runner',
      prettierPath: '<rootDir>/node_modules/prettier/index.js',
    },
  ],
};
