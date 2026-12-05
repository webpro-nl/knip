import { api } from 'encore.dev/api';
import { Topic } from 'encore.dev/pubsub';
import { SQLDatabase } from 'encore.dev/storage/sqldb';
import knex from 'knex';

export interface Site {
  id: number;
  url: string;
}

export const SiteAddedTopic = new Topic<Site>('site.added', { deliveryGuarantee: 'at-least-once' });

export const add = api({ expose: true, method: 'POST', path: '/site' }, async (params: { url: string }) => {
  const [site] = await Sites().insert({ url: params.url }, '*');
  await SiteAddedTopic.publish(site);
  return site;
});

export const list = api({ expose: true, method: 'GET', path: '/site' }, async () => ({
  sites: await Sites().select(),
}));

const SiteDB = new SQLDatabase('site', { migrations: './migrations' });

const orm = knex({ client: 'pg', connection: SiteDB.connectionString });

const Sites = () => orm<Site>('site');
