export default ({ command, mode }) => ({
  test: { setupFiles: command === 'serve' && mode === 'development' ? ['./test/dev.setup.ts'] : [] },
});
