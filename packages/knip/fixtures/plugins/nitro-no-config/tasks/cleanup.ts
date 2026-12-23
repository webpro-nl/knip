import { defineTask } from 'nitro/task';

export default defineTask({
  meta: { name: 'cleanup' },
  run: () => ({ result: 'done' }),
});
