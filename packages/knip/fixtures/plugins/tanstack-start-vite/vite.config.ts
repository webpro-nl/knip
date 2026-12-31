import { tanstackStart } from '@tanstack/react-start/plugin/vite';

export default {
  root: 'web',
  plugins: [
    tanstackStart({
      srcDirectory: './app',
      router: { entry: 'start-router', generatedRouteTree: 'generated/route-tree.ts' },
      client: { entry: './browser.tsx' },
    }),
  ],
};
