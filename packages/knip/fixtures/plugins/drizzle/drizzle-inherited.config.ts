const schema = process.env.KNIP_TEST_DRIZZLE_SCHEMA ?? './src/**/*.sql.ts';
if (!schema) throw new Error('Missing schema path');

export default { __proto__: { schema } };
