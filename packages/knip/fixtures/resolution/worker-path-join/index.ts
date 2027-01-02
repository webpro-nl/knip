import * as childProcess from 'node:child_process';
import { fork, spawn } from 'node:child_process';
import fs from 'node:fs';
import path, { join, resolve, join as j } from 'node:path';
import { Worker, Worker as WT } from 'node:worker_threads';
import './esm.mjs';
import './shim.mjs';
import './shim-filename.mjs';
import { run } from './scripts/cli.mjs';

run();

new Worker(path.join(__dirname, 'workers', 'compute.js'));
new Worker(path.resolve(__dirname, './workers/render.js'));

new Worker(join(__dirname, 'workers/destructured-join.js'));
fork(resolve(__dirname, 'scripts/destructured-resolve.js'));

fork(path.join(__dirname, 'scripts/typecheck.js'));
spawn(path.join(__dirname, 'scripts/lint.js'));
childProcess.execFile(path.resolve(__dirname, './scripts/format.js'));

const bound = path.join(__dirname, 'workers/bound.js');
new Worker(bound);

new WT(path.join(__dirname, 'workers/aliased-worker-class.js'));

spawn(process.execPath, [path.resolve(path.join(__dirname, 'scripts/nested.js'))]);

fs.readFileSync(path.join(__dirname, 'templates', 'banner.ts'), 'utf8');

// Whatever consumes the path, the file is referenced:

fs.writeFileSync(path.join(__dirname, 'generated/routes.ts'), '');
fs.existsSync(path.resolve(__dirname, 'scripts/postinstall.js'));

// No reference:

fork(path.join(__dirname, 'scripts/missing.js'));
fs.readdirSync(path.join(__dirname, 'plugins'));
fork(path.join(path.resolve(), 'scripts/cwd.js'));
path.resolve(__dirname, '/workers/absolute.js');
path.resolve(__dirname, './node_modules/react/jsx-runtime.js');

fs.readFileSync(path.join(__dirname, 'types/readme.d.ts'), 'utf8');

const workersDir = path.join(__dirname, 'workers');
new Worker(path.join(workersDir, 'const-directory.js'));

function start(__dirname: string) {
  fork(path.join(__dirname, 'scripts/shadowed.js'));
}
start(path.resolve());

fork('./scripts/bare.js');

const otherDir = '/tmp';
new Worker(path.join(otherDir, 'workers/not-dirname.js'));

const dynamicName = 'dynamic.js';
new Worker(path.join(__dirname, 'workers', dynamicName));

fork(j(__dirname, 'scripts/aliased-path-helper.js'));
