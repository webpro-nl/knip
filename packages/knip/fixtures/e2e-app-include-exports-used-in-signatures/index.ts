import type { Connection } from './connection';
import { createHandler } from './handler';

export const run = (conn: Connection) => [conn, createHandler()];
