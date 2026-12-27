import { defineBuildConfig } from 'unbuild';

export default defineBuildConfig({
  entries: ['src/browser'],
  outDir: 'dist-browser',
});
