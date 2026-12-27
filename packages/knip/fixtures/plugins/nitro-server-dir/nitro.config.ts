// https://nitro.build/config
export default defineNitroConfig({
  serverDir: './src',
  serverEntry: './web/entry.ts',
  plugins: ['./telemetry/tracing.ts'],
});
