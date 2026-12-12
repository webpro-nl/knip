import type { VercelConfig } from '@vercel/config/v1';

export const config: VercelConfig = {
  builds: [{ src: 'index.html', use: '@vercel/static' }],
};
