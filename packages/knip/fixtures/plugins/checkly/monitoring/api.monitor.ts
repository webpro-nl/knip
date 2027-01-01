import * as path from 'node:path';
import { ApiCheck } from 'checkly/constructs';
import { baseUrl } from './base-url';

new ApiCheck('api', {
  name: 'API',
  setupScript: { entrypoint: path.join(__dirname, '../scripts/sign-in.ts') },
  tearDownScript: { entrypoint: 'hooks/sign-out.ts' },
  request: { method: 'GET', url: baseUrl },
});
