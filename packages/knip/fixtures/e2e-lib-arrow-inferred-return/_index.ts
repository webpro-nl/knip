import { entry } from '@fixtures/e2e-lib-arrow-inferred-return';

export const handler = entry.createHandler();
export const status = handler.run({ force: true });
export const files = await entry.getDownloadFiles();

status;
files.map(file => file.name);
