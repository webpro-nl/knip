export default {
  test: {
    runner: './vitest/runner.ts',
    diff: './vitest/diff-options.ts',
    typecheck: {
      enabled: true,
      checker: 'vue-tsc',
    },
    projects: [
      {
        test: {
          name: 'inline-diff',
          diff: { expand: false },
        },
      },
    ],
  },
};
