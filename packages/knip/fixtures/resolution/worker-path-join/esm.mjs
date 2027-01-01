import { execFile, spawn } from 'node:child_process';
import path, { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

spawn(process.execPath, [resolve(import.meta.dirname, 'scripts/launcher.mjs')]);

spawn(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'workers', 'host.cjs')]);

execFile('node', [path.join(path.dirname(new URL(import.meta.url).pathname), 'scripts/analyze.mjs')]);

// No reference:

const here = dirname(fileURLToPath(import.meta.url));
spawn(process.execPath, [join(here, 'scripts/other-name.js')]);

const cwdUrl = pathToFileURL(`${process.cwd()}/`);
spawn(process.execPath, [join(fileURLToPath(new URL('.', cwdUrl)), 'scripts/other-base.js')]);
spawn(process.execPath, [join(dirname(new URL(cwdUrl).pathname), 'scripts/other-base.js')]);

function build() {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  spawn(process.execPath, [join(__dirname, 'scripts/function-const.js')]);
}
build();
