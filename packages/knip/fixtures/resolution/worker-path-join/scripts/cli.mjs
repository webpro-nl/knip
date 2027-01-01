import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const run = () => {
  fs.readFileSync(path.join(fileURLToPath(new URL('..', import.meta.url)), 'workers', 'settings.js'), 'utf8');
  fs.readFileSync(path.resolve(fileURLToPath(import.meta.url), '../../workers/proxy.mjs'), 'utf8');
};

export const unused = () => {};

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) run();
