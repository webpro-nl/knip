module.exports = {
  rootDir: '..',
  preset: './jest.preset.js',
  projects: [{ rootDir: 'e2e', testMatch: ['**/*.int-spec.js'] }],
};
