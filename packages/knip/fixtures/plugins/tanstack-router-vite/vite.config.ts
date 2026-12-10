import { tanstackRouter } from '@tanstack/router-plugin/vite';

export default {
  root: 'app',
  plugins: [
    tanstackRouter({
      target: 'react',
      generatedRouteTree: './src/generated/route-tree.ts',
    }),
  ],
};
