import { defineConfig } from 'cypress';

export default defineConfig({
  reporter: 'cypress-multi-reporters',
  reporterOptions: {
    configFile: 'reporter-config.ci.json',
  },
  e2e: {},
  component: { supportFile: 'cypress/support/component.ts' },
});
