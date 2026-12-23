import { join } from 'node:path';
import type { PlaywrightTestConfig } from '@playwright/test';

const config: PlaywrightTestConfig = {
  reporter: [[join(import.meta.dirname, 'esmodule-reporter.mts')]],
};

export default config;
