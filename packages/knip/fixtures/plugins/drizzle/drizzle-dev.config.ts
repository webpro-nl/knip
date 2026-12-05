import type { Config } from 'drizzle-kit';

const devSchemas = ['./src/dev/schema.ts'];

export default {
  schema: ['./src/schema/*.ts', ...devSchemas],
} satisfies Config;
