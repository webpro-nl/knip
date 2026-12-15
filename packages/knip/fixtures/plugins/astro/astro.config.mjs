import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://example.com',
  integrations: [mdx(), sitemap()],
  image: {
    service: {
      build: { entrypoint: './src/image-service-build.ts' },
      runtime: { entrypoint: './src/image-service-runtime.ts' },
    },
  },
});
