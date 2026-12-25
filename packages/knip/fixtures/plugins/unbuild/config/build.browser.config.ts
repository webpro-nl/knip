import { defineBuildConfig } from 'unbuild';

export default defineBuildConfig({
  entries: ['src/browser.ts'],
  outDir: 'dist-browser',
});
