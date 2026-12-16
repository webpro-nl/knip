const { defineConfig } = require('cypress');

if (!process.env.KNIP_TEST_CYPRESS_BASE_URL) throw new Error('Missing base URL');

module.exports = defineConfig({
  e2e: {
    baseUrl: process.env.KNIP_TEST_CYPRESS_BASE_URL,
    specPattern: 'a11y/**/*.a11y.js',
    supportFile: 'cypress/support/a11y.ts',
    setupNodeEvents(on) {
      on('task', { log: message => console.log(message) ?? null });
    },
  },
});
