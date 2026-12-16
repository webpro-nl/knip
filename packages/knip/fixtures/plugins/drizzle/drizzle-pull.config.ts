if (!process.env.KNIP_TEST_DRIZZLE_DATABASE_URL) throw new Error('Missing database URL');

export default {
  dialect: 'postgresql',
  dbCredentials: { url: process.env.KNIP_TEST_DRIZZLE_DATABASE_URL },
};
