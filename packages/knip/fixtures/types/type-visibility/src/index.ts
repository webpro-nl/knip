import {
  connect,
  fetchData,
  initialize,
  setLogLevel,
  createConnection,
  setHandler,
  type QueryResult,
  type UserEntity,
  type Document,
  applyFilters,
  type DirectlyUsed,
  configure,
  readAnnotatedHelper,
  readPrivateParam,
  setRetry,
} from './lib.ts';
import { setFormatter } from './typeof-param.ts';
import { listDownloads } from './helper-return.ts';
import { listUploads } from './member-call.ts';
import { getReceipt } from './member-result.ts';
import { getParent } from './this-type.ts';

connect({ host: '', port: 0 });
fetchData();
initialize();
setLogLevel(0);
createConnection();
setHandler(() => {});

const r: QueryResult = { ok: true, data: '' };
void r;

const u: UserEntity = { id: '', createdAt: 0, name: '' };
void u;

const d: Document = { meta: { version: 1 }, content: '' };
void d;

applyFilters([]);

const x: DirectlyUsed = { value: 1 };
void x;

configure({ timeout: 100 });
readAnnotatedHelper();
readPrivateParam();
setRetry(() => {});

setFormatter(() => {});
listDownloads();
listUploads();
getReceipt();
getParent();
