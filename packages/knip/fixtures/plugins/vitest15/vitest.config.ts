export default {
  root: 'lib',
  test: {
    include: ['src/**/*.test.ts'],
    setupFiles: ['./setup.ts'],
    snapshotEnvironment: './snapshot-environment.ts',
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.unit.ts'],
          setupFiles: ['./unit.setup.ts'],
        },
      },
    ],
  },
};
