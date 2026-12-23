import { defineTask } from 'nitropack/runtime';

export default defineTask({
  meta: { name: 'cleanup' },
  run: () => ({ result: 'done' }),
});
