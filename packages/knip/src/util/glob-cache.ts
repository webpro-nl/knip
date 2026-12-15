import type { GlobInputs } from 'globster';
import { lstatSync, statSync } from 'node:fs';
import { createDiskCache } from './disk-cache.ts';

type Stamp = number | 'directory' | undefined;
type Snapshot = Map<string, Stamp>;

interface Entry {
  paths: ReadonlySet<string>;
  directories: Snapshot;
  files: Snapshot;
}

const directoryMtime = (path: string) => {
  const stat = statSync(path, { throwIfNoEntry: false });
  return stat?.isDirectory() ? stat.mtimeMs : undefined;
};

const fileStamp = (path: string) => {
  const probe = path.endsWith('/.gitignore') ? lstatSync : statSync;
  const stat = probe(path, { throwIfNoEntry: false });
  return stat?.isDirectory() ? 'directory' : stat?.isFile() ? stat.mtimeMs : undefined;
};

const createSnapshotReader = <S extends Stamp>(readStamp: (path: string) => S) => {
  const current = new Map<string, S | undefined>();
  const stamp = (path: string): S | undefined => {
    if (current.has(path)) return current.get(path);
    let value: S | undefined;
    try {
      value = readStamp(path);
    } catch {}
    current.set(path, value);
    return value;
  };

  const valid = (snapshot: Snapshot) => {
    for (const [path, value] of snapshot) if (stamp(path) !== value) return false;
    return true;
  };

  const capture = (paths: Set<string>) => {
    const snapshot: Snapshot = new Map();
    for (const path of paths) snapshot.set(path, stamp(path));
    return snapshot;
  };

  return { stamp, valid, capture };
};

export const createGlobCache = (cacheLocation: string) => {
  const store = createDiskCache<Entry>(cacheLocation, 'glob-paths');
  const directories = createSnapshotReader(directoryMtime);
  const files = createSnapshotReader(fileStamp);
  const knownGitignores = new Map<string, boolean>();

  const get = (keyParts: string[], find: (inputs: GlobInputs) => Set<string>, gitignore = false) => {
    const key = JSON.stringify(keyParts);
    const cached = store.get(key);
    if (cached && directories.valid(cached.directories) && files.valid(cached.files)) {
      if (gitignore) {
        for (const dir of cached.directories.keys()) {
          if (!knownGitignores.has(dir))
            knownGitignores.set(dir, typeof cached.files.get(`${dir}/.gitignore`) === 'number');
        }
      }
      return cached.paths;
    }
    const fileInputs = new Set<string>();
    const inputs: GlobInputs = { directories: new Set(), files: fileInputs, missing: fileInputs };
    const paths = find(inputs);
    if (paths.size && !inputs.readError) {
      store.set(key, {
        paths,
        directories: directories.capture(inputs.directories),
        files: files.capture(inputs.files),
      });
    } else if (cached) store.delete(key);
    return paths;
  };

  return { get, knownGitignores, directoryMtime: directories.stamp, flush: store.flush };
};
