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
      {
        test: {
          name: 'native-typecheck',
          typecheck: { checker: 'tsgo' },
        },
      },
      {
        test: {
          name: 'path-typecheck',
          typecheck: { checker: './node_modules/typescript/bin/tsc' },
        },
      },
    ],
  },
};
