import { test } from '@playwright/test';
import { baseUrl } from './base-url';

test('shop', ({ page }) => page.goto(baseUrl));
