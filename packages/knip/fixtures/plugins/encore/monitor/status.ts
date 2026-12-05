import { api } from 'encore.dev/api';
import { MonitorDB } from './check.ts';

export const status = api({ expose: true, method: 'GET', path: '/status' }, async () => {
  const rows = MonitorDB.query`SELECT DISTINCT ON (site_id) site_id, up FROM checks`;
  const sites = [];
  for await (const row of rows) sites.push(row);
  return { sites };
});
