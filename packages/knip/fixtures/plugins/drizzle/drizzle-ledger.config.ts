import { defineConfig as defineDrizzleConfig } from 'drizzle-kit';

if (!process.env.KNIP_TEST_DRIZZLE_DATABASE_URL) throw new Error('Missing ledger database URL');

const defaults = { schema: './history.ts' };

export default defineDrizzleConfig({
  ...defaults,
  schema: ['./src/ledger.ts'],
});
