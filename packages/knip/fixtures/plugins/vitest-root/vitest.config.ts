export default ({ mode }: { mode: string }) => ({
  test: {
    include: ['src/*.unit.ts'],
    setupFiles: mode === 'production' ? ['./src/setup.ts'] : [],
  },
});
