import { defineConfig } from 'cypress';

export default defineConfig({
  reporter: 'junit',
  reporterOptions: {
    mochaFile: 'results/[hash].xml',
  },
  e2e: {
    reporter: 'spec',
  },
  component: {
    reporter: 'github-actions',
  },
});
