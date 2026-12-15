import type { MainOptions } from './util/create-options.ts';
import { type FileDescriptor, FileEntryCache } from './util/file-entry-cache.ts';
import { timerify } from './util/Performance.ts';
import { version } from './version.ts';

const dummyFileDescriptor: FileDescriptor<any> = { key: '', changed: true, notFound: true };

export class CacheConsultant<T> {
  private cache: FileEntryCache<T> | undefined;
  getFileDescriptor: (filePath: string) => FileDescriptor<T> = () => dummyFileDescriptor;
  reconcile: () => boolean = () => false;
  removeEntry: (filePath: string) => void = () => {};
  setFileData: (filePath: string, data: T) => void = () => {};

  constructor(name: string, options: MainOptions) {
    if (!options.isCache) return;
    const cacheName = `${name.replace(/[^a-z0-9]/g, '-').replace(/-*$/, '')}-${options.isProduction ? '-prod' : ''}-${version}`;
    this.cache = new FileEntryCache(cacheName, options.cacheLocation);
    this.getFileDescriptor = timerify(this.cache.getFileDescriptor.bind(this.cache));
    this.reconcile = timerify(this.cache.reconcile.bind(this.cache));
    this.removeEntry = timerify(this.cache.removeEntry.bind(this.cache));
    this.setFileData = this.cache.setFileData.bind(this.cache);
  }

  getCachedFile(filePath: string, isValid?: (data: T) => boolean): T | undefined {
    if (!this.cache) return undefined;
    const fd = this.cache.getFileDescriptor(filePath);
    if (fd.changed || !fd.meta?.data) return undefined;
    if (isValid && !isValid(fd.meta.data)) {
      this.cache.invalidateEntry(fd.key);
      return undefined;
    }
    return fd.meta.data;
  }

  getEntries(): ReadonlyMap<string, { data?: T }> | undefined {
    return this.cache?.cache;
  }
}
