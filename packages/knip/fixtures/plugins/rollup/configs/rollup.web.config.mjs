import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default {
  input: ['web/main.js', resolve(__dirname, '../web/admin.js')],
  output: { dir: 'dist' },
};
