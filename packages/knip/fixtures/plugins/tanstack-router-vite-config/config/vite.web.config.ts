import { TanStackRouterVite } from '@tanstack/router-vite-plugin';

export default {
  root: 'app',
  plugins: [TanStackRouterVite({ generatedRouteTree: './src/route-tree.gen.ts' })],
};
