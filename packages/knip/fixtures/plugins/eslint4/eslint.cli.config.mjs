import { defineConfig } from 'eslint/config';

export default defineConfig([
  {
    settings: {
      'import-x/resolver': { oxc: {} },
    },
  },
]);
