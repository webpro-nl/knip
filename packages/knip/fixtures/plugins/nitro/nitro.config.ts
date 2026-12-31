import { defineNitroConfig } from 'nitropack/config';

// https://nitro.build/config
export default defineNitroConfig({
  compatibilityDate: '2025-12-13',
  srcDir: 'server',
  imports: false,
  modules: ['./modules/my-module.ts'],
  errorHandler: ['~/error'],
  handlers: [{ route: '/health', handler: './handlers/health' }],
  plugins: ['~~/shared/logger.ts', './telemetry/tracing.ts'],
});
