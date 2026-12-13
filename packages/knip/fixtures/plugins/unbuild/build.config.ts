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
      globOptions: { ignore: ['**/*.demo.ts'] },
    },
    {
      builder: 'mkdist',
      input: './src/theme',
      pattern: ['**/*.ts', '!**/*.stories.ts'],
      outDir: './build/theme',
    },
    './src/runtime/',
    {
      builder: 'copy',
      input: './src/assets/',
      outDir: './build/assets',
    },
  ],
  replace: {
    __VERSION__: process.env.KNIP_TEST_UNBUILD_VERSION,
  },
});
