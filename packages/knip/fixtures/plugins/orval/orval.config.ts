import { defineConfig } from 'orval';

export default defineConfig({
  admin: {
    output: {
      workspace: 'src/admin',
      target: 'gen/index.ts',
      override: {
        mcp: {
          server: {
            path: './src/mcp-server.ts',
            name: 'createServer',
          },
        },
        mutator: {
          path: 'http-client.ts',
          name: 'httpClient',
        },
      },
    },
    input: './admin.yaml',
  },
  petstore: {
    output: {
      target: 'src/petstore.ts',
      override: {
        mutator: {
          path: './src/custom-instance.ts',
          name: 'customInstance',
        },
      },
    },
    input: {
      target: './petstore.yaml',
      override: {
        transformer: './src/transformer.ts',
      },
    },
  },
});
