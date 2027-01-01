import { defineConfig } from 'checkly';
import { EmailAlertChannel } from 'checkly/constructs';

const email = new EmailAlertChannel('email', { address: 'shop@example.com' });

const config = defineConfig({
  projectName: 'Shop',
  logicalId: 'shop',
  checks: {
    alertChannels: [email],
    checkMatch: 'monitoring/**/*.monitor.ts',
    ignoreDirectoriesMatch: ['monitoring/drafts/**'],
    browserChecks: { testMatch: 'monitoring/**/*.browser.ts' },
    multiStepChecks: { testMatch: ['monitoring/**/*.steps.ts'] },
    playwrightConfigPath: './e2e/suite.config.ts',
    playwrightChecks: [{ logicalId: 'suite', name: 'Suite' }],
  },
});

export default config;
