import { defineApplication, defineCliConfig } from 'sanity/cli';

export default defineCliConfig({
  app: defineApplication({
    title: 'Dashboard',
    name: 'dashboard',
    slug: 'dashboard',
    organizationId: 'organization-id',
    entry: './src/Dashboard',
  }),
  reactCompiler: true,
});
