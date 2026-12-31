import { test } from '@playwright/test';

test('profile', async ({ page }) => page.goto('/profile'));
