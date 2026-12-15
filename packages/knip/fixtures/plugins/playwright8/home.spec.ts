import { test } from '@playwright/test';
import { open } from './helper.ts';

test('home', async ({ page }) => {
  await open(page);
});
