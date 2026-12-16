import { defineConfig } from 'cypress';

if (!process.env.KNIP_TEST_CYPRESS_BASE_URL) throw new Error('Missing base URL');

export default defineConfig({
  e2e: {
    baseUrl: process.env.KNIP_TEST_CYPRESS_BASE_URL,
    specPattern: '**/*.e2e.js',
    reporter: 'mochawesome',
  },
  component: {
    specPattern: ['**/*.component.js'],
    reporter: 'mocha-junit-reporter',
  },
});
