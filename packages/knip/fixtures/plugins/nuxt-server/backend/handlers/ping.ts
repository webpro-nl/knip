import { database } from '#server/utils/database';

export default defineEventHandler(() => database.connected);
