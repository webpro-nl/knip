// https://nitro.build/config
export default defineNitroConfig({
  serverDir: false,
  plugins: ['./telemetry/tracing.ts'],
});
