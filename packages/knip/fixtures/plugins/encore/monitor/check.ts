import { api } from 'encore.dev/api';
import { CronJob } from 'encore.dev/cron';
import { SQLDatabase } from 'encore.dev/storage/sqldb';
import { checks } from './events';

const db = new SQLDatabase('monitor');

export const check = api({}, async () => {
  await db.exec`SELECT 1`;
  await checks.publish({ time: Date.now() });
});

new CronJob('check-database', { every: '1h', endpoint: check });
