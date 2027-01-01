import { pino } from 'pino';

pino({ transport: { target: 'pino-logflare' } });
