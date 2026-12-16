import { defineCliConfig } from 'sanity/cli';

export default defineCliConfig({
  app: {
    organizationId: 'organization-id',
    entry: './src/Dashboard.tsx',
  },
});
