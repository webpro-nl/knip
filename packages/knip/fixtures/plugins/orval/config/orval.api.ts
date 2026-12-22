import { defineConfig } from 'orval';

export default defineConfig({
  api: {
    input: './api.yaml',
    output: {
      target: 'generated/api.ts',
      override: {
        mutator: {
          path: 'mutator/api-instance.ts',
          name: 'apiInstance',
        },
      },
    },
  },
});
