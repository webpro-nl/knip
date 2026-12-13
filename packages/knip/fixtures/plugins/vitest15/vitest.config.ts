export default {
  root: 'lib',
  test: {
    include: ['src/**/*.test.ts'],
    setupFiles: ['./setup.ts'],
    snapshotEnvironment: './snapshot-environment.ts',
  },
};
