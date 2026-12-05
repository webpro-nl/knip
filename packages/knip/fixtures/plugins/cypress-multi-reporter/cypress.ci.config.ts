import { defineConfig } from 'cypress';

export default defineConfig({
  reporter: 'cypress-multi-reporters',
  reporterOptions: {
    configFile: 'reporter-config.ci.json',
  },
  e2e: {
    supportFile: 'cypress/support/e2e.ts',
  },
});
