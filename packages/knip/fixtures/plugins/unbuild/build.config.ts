import { defineBuildConfig } from 'unbuild';

if (!process.env.KNIP_TEST_UNBUILD_VERSION) throw new Error('Missing version');

export default defineBuildConfig({
  entries: [
    './src/index',
    'src/cli.ts',
    {
      builder: 'mkdist',
      input: './src/package/components/',
      outDir: './build/components',
    },
  ],
  replace: {
    __VERSION__: process.env.KNIP_TEST_UNBUILD_VERSION,
  },
});
