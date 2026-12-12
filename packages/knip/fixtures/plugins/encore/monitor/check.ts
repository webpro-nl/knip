import { api } from 'encore.dev/api';
import { CronJob } from 'encore.dev/cron';
import { Subscription, Topic } from 'encore.dev/pubsub';
import { SQLDatabase } from 'encore.dev/storage/sqldb';
import { type Site, SiteAddedTopic } from '../site/site.ts';
import { ping } from './ping.ts';

export const check = api({ expose: true, method: 'POST', path: '/check/:siteID' }, async (p: { siteID: number }) => {
  await doCheck({ id: p.siteID, url: 'https://encore.dev' });
});

export const checkAll = api({ expose: true, method: 'POST', path: '/check-all' }, async () => {});

const _cron = new CronJob('check-all', { title: 'Check all sites', every: '1h', endpoint: checkAll });

async function doCheck(site: Site) {
  const { up } = await ping({ url: site.url });
  await TransitionTopic.publish({ site, up });
}

export const MonitorDB = new SQLDatabase('monitor', { migrations: './migrations' });

const _sub = new Subscription(SiteAddedTopic, 'check-site', { handler: doCheck });

export const TransitionTopic = new Topic<{ site: Site; up: boolean }>('uptime-transition', {
  deliveryGuarantee: 'at-least-once',
});
