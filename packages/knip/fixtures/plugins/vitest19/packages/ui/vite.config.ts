import { playwright } from '@vitest/browser-playwright';

export default {
  test: {
    dir: 'checks',
    setupFiles: ['./setup.ts'],
    browser: {
      enabled: true,
      provider: playwright(),
      testerHtmlPath: './tester.html',
      instances: [
        { browser: 'chromium', setupFiles: ['./ratio-setup.ts'] },
        { browser: 'firefox', testerHtmlPath: './firefox.html', include: ['*.firefox.ts'] },
      ],
    },
  },
};
