import { api } from 'encore.dev/api';
import { secret } from 'encore.dev/config';
import log from 'encore.dev/log';
import { Subscription } from 'encore.dev/pubsub';
import { TransitionTopic } from '../monitor/check.ts';

const webhookURL = secret('SlackWebhookURL');

export const notify = api<{ text: string }>({}, async ({ text }) => {
  const resp = await fetch(webhookURL(), { method: 'POST', body: JSON.stringify({ text }) });
  if (resp.status >= 400) log.error('slack notification failed');
});

const _sub = new Subscription(TransitionTopic, 'slack-notification', {
  handler: async event => notify({ text: `*${event.site.url} is ${event.up ? 'back up.' : 'down!'}*` }),
});
