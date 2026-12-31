import { defineConfig } from '@playwright/test';
import { reporter } from './packages/app/reporter.ts';

export default defineConfig({
  reporter: [[reporter], ['./node_modules/monocart-reporter']],
  webServer: [
    { command: 'npm run serve -- server.ts', cwd: 'packages/app' },
    { command: 'mocha "specs/*.js" --ignore specs/skip.js', cwd: 'service' },
  ],
});
