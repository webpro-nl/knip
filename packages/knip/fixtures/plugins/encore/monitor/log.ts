import dayjs from 'dayjs';
import { Subscription } from 'encore.dev/pubsub';
import { checks } from './events';

new Subscription(checks, 'log-check', {
  handler: async ({ time }) => console.log(dayjs(time).format()),
});
