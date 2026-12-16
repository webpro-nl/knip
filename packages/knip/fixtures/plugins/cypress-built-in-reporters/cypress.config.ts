import { defineConfig } from 'cypress';

export default defineConfig({
  reporter: 'junit',
  reporterOptions: {
    mochaFile: 'results/[hash].xml',
  },
  e2e: {
    reporter: 'spec',
    supportFile: 'cypress/support/setup.ts',
  },
  component: {
    devServer: { framework: 'react', bundler: 'vite' },
    reporter: 'github-actions',
  },
});
