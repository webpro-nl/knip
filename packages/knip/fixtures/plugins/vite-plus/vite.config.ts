import { defineConfig } from 'vite-plus';
import { sharedTasks } from './tooling/tasks.ts';

export default defineConfig({
  pack: [
    {
      entry: ['src/library.ts'],
      deps: {
        neverBundle: ['external-dep'],
      },
    },
    {
      entry: { utils: 'src/utils.ts' },
      onSuccess: 'node scripts/copy-styles.ts',
      publint: true,
    },
  ],
  run: {
    tasks: {
      sprite: {
        command: 'node scripts/build-sprite.ts',
      },
      fonts: 'node scripts/subset-fonts.ts',
      typecheck: 'astro check',
      ...sharedTasks,
    },
  },
  staged: {
    '*.ts': 'node scripts/check-format.ts',
  },
});
