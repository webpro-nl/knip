import { createClient, formatMode, getService, useDefaults, type OuterReport } from './values.ts';
import { nestedRun } from './nested.ts';

createClient({ host: 'localhost' });
formatMode(0);
getService();
useDefaults({ retries: 3 });
nestedRun();

const report: OuterReport = { detail: { code: 1 } };
void report;
