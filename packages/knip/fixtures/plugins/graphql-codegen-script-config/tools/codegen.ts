export default {
  schema: '../src/schema.graphql',
  generates: {
    './generated/tools.ts': {
      plugins: ['typescript'],
    },
  },
};
