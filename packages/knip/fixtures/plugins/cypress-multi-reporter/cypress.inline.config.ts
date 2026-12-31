import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    reporter: 'cypress-multi-reporters',
    reporterOptions: {
      reporterEnabled: 'spec, cypress-mochawesome-reporter',
    },
  },
  component: {
    supportFile: 'cypress/support/component.ts',
    reporter: 'cypress-multi-reporters',
    reporterOptions: {
      reporterEnabled: ['dot', 'mocha-teamcity-reporter'],
    },
  },
});
