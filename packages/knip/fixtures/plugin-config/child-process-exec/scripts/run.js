import { execFileSync } from 'node:child_process';

execFileSync('yarn', ['check', '--fix']);
