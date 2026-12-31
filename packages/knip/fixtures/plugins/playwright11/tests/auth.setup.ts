import { test as setup } from '@playwright/test';
import { login } from './login.ts';

setup('authenticate', async ({ page }) => login(page));
