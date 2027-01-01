import { execSync } from 'node:child_process';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

execSync('drizzle-kit export --dialect=postgresql --schema=./src/audit/schema.ts', { cwd: root });
