import fs from 'node:fs';
// oxlint-disable-next-line no-restricted-imports
import path from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { version } from '../version.ts';
import { debugLog } from './debug.ts';
import { isFile } from './fs.ts';

export const createDiskCache = <V>(cacheLocation: string, name: string) => {
  const cacheFilePath = path.resolve(cacheLocation, `${name}-${version}.cache`);
  let cache = new Map<string, V>();
  let isDirty = false;

  if (isFile(cacheFilePath)) {
    try {
      cache = deserialize(fs.readFileSync(cacheFilePath));
    } catch {
      debugLog('*', `Error reading cache from ${cacheFilePath}`);
    }
  }

  return {
    get: (key: string) => cache.get(key),
    set(key: string, value: V) {
      cache.set(key, value);
      isDirty = true;
    },
    delete(key: string) {
      if (cache.delete(key)) isDirty = true;
    },
    flush() {
      if (!isDirty) return;
      try {
        fs.mkdirSync(path.dirname(cacheFilePath), { recursive: true });
        fs.writeFileSync(cacheFilePath, serialize(cache));
        isDirty = false;
      } catch {
        debugLog('*', `Error writing cache to ${cacheFilePath}`);
      }
    },
  };
};
