import { expect, type Page } from '@playwright/test';

export async function login(page: Page) {
  await expect(page).toHaveTitle('Home');
}
