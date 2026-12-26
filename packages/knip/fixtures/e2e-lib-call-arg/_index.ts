import { entry } from '@fixtures/e2e-lib-call-arg';

export const configs = entry.listConfigs();
configs.map(c => c.url);
