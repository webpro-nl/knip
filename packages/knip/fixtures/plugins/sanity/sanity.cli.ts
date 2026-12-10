import { defineCliConfig } from 'sanity/cli';

export default defineCliConfig({
  api: {
    projectId: 'project-id',
    dataset: 'production',
  },
  app: {
    organizationId: 'organization-id',
    entry: './src/Dashboard.tsx',
  },
});
