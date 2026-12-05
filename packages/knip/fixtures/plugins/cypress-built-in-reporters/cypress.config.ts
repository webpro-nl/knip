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
    devServer: { framework: 'react', bundler: 'vite' },
    reporter: 'github-actions',
  },
});
