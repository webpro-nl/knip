import { fileURLToPath } from 'node:url';

export const reporter = fileURLToPath(import.meta.resolve('playwright-ctrf-json-reporter'));
