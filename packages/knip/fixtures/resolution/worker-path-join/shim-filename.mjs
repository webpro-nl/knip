import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isolatedScript = path.join(__dirname, 'scripts/run-isolated.mjs');
spawn('node', [isolatedScript]);
