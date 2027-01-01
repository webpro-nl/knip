import pino, { transport } from 'pino';
import './named.ts';
const OpenobserveTransport = require('@openobserve/pino-openobserve');

pino.transport({ target: 'pino-pretty' });

pino.transport({
  targets: [
    { target: 'pino-loki', level: 'error' },
    { target: './transports/datadog.mts', options: { destination: '/dev/null' } },
  ],
});

pino.transport({
  pipeline: [
    { target: './transports/transform.mjs' },
    { target: 'pino-mongodb' },
  ],
});

transport({ target: 'pino-syslog' });

pino({ transport: { target: 'pino-elasticsearch' } });

pino({
  transport: {
    targets: [{ target: '@axiomhq/pino' }],
  },
});

pino({
  transport: {
    pipeline: [
      { target: './transports/pipeline-transform.js' },
      { target: 'pino-socket' },
    ],
  },
});

pino({
  level: 'info',
  transport: {
    target: OpenobserveTransport,
  },
});

pino({
  transport: process.env.NODE_ENV === 'production' ? { target: 'pino-seq' } : { target: 'pino-roll' },
});

pino({
  level: 'info',
  ...(process.env.DD_API_KEY && { transport: { target: 'pino-datadog-transport' } }),
});

pino({
  ...(process.env.SENTRY_DSN
    ? { transport: { target: 'pino-sentry-transport' } }
    : { transport: { target: 'pino-opentelemetry-transport' } }),
});

// TODO support ref
const transports = [
  { target: 'pino/file', options: { destination: 1 } },
  { target: 'my-custom-transport', options: { someParameter: true } },
];

pino(pino.transport({ targets: transports }));
