const apps = {
  local: {},
  'workflow-preview': { input: './src/preview.ts' },
};

const project = ({ mode }) => ({ test: { setupFiles: mode === 'test' ? ['./test/setup.ts'] : [] } });

export default ({ command, mode }) => ({
  build: { rollupOptions: { input: apps[mode].input } },
  test: { projects: command === 'build' ? [project] : [] },
});
