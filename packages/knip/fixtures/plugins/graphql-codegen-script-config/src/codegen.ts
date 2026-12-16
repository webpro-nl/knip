import { getClientPlugins } from './codegen-helpers.ts';

const config = {
  schema: './src/schema.graphql',
  documents: './src/operations.graphql',
  generates: {
    './src/generated/graphql.ts': {
      plugins: getClientPlugins(),
    },
  },
  hooks: {
    afterAllFileWrite: 'node scripts/format.js',
  },
};

export default config;
