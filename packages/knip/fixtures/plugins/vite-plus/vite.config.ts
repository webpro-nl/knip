import { defineConfig } from 'vite-plus';
import { sharedTasks } from './tooling/tasks.ts';

export default defineConfig({
  pack: [
    {
      entry: ['src/worker.ts'],
      deps: {
        neverBundle: ['picocolors'],
      },
    },
    {
      entry: { dispatch: 'src/dispatch.ts' },
      deps: {
        neverBundle: (id: string) => id === './worker.js',
      },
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
