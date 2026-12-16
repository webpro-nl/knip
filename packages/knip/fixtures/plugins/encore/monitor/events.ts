import { Topic } from 'encore.dev/pubsub';

export const checks = new Topic<{ time: number }>('checks', { deliveryGuarantee: 'at-least-once' });
