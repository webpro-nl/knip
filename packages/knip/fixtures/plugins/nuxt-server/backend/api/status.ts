import { serviceName } from '#server';
import { database } from '#server/utils/database';

export default defineEventHandler(() => ({ serviceName, connected: database.connected }));
