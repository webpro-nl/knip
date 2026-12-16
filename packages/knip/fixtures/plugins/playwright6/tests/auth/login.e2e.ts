import { test } from '@playwright/test';
import { login } from './helpers';

test('login', async ({ page }) => login(page));
