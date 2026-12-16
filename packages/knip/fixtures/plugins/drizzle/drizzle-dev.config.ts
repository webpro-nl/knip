import type { Config } from 'drizzle-kit';

const devSchemas = ['./src/dev/schema.ts'];

export default {
  schema: ['./src/schema/*.ts', './src/queue/', ...devSchemas],
} satisfies Config;
