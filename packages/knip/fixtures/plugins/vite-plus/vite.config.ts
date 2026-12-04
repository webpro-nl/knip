import { defineConfig } from 'vite-plus';
import { sharedTasks } from './tooling/tasks.ts';

export default defineConfig({
  pack: [
    {
      cwd: 'src',
      entry: ['library.ts'],
      deps: {
        neverBundle: ['external-dep'],
      },
    },
    {
      entry: { utils: 'src/utils.ts' },
    },
  ],
  run: {
    tasks: {
      sprite: {
        command: 'node scripts/build-sprite.ts',
      },
      fonts: 'node scripts/subset-fonts.ts',
      ...sharedTasks,
    },
  },
  staged: {
    '*.ts': 'node scripts/check-format.ts',
  },
});
