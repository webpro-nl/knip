import { createRequire } from 'node:module';
import module from 'module';

createRequire(import.meta.url).resolve('@changesets/cli');
createRequire(import.meta.url)('electron');
module.createRequire(import.meta.url).resolve('next/package.json');
createRequire(import.meta.url)('./worker.cjs');

// Ignored

createRequire('/path/to/package.json').resolve('esbuild');
createRequire('/path/to/package.json')('./file.cjs');
loadFrom(import.meta.url)('./file.cjs');
