import { playwright } from '@vitest/browser-playwright';

export default {
  test: {
    setupFiles: ['./setup.ts'],
    browser: {
      enabled: true,
      provider: playwright(),
      testerHtmlPath: './tester.html',
      instances: [{ browser: 'chromium' }, { browser: 'firefox', testerHtmlPath: './firefox.html' }],
    },
  },
};
