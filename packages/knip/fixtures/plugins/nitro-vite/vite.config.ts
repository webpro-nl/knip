import { nitro } from 'nitro/vite';

export default () => ({
  root: './app',
  plugins: [nitro({ serverDir: './backend', modules: [() => {}] })],
  nitro: {
    serverDir: './legacy',
    errorHandler: './on-error.ts',
  },
});
