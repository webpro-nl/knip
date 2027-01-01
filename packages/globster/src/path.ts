import path from 'node:path';

const isWin = process.platform === 'win32';

export const isAbsolute = path.isAbsolute;

export const dirname = path.posix.dirname;

export const join = path.posix.join;

export const child = (dir: string, name: string) => (dir.endsWith('/') ? dir + name : `${dir}/${name}`);

export const toPosix = isWin ? (value: string) => value.split(path.sep).join(path.posix.sep) : (value: string) => value;

export const normalizeDirectory = (dir: string) => {
  const directory = isWin && /^[A-Za-z]:$/.test(dir) ? `${dir}/` : dir;
  if (typeof directory !== 'string' || !isAbsolute(directory))
    throw new TypeError(`Expected an absolute path, received ${dir}`);
  return toPosix(path.resolve(directory));
};

export const rootOf = (dir: string) => toPosix(path.parse(dir).root);

export const parentOf = (dir: string, rootLength: number) => {
  const index = dir.lastIndexOf('/');
  return index < rootLength ? dir.slice(0, rootLength) : dir.slice(0, index);
};

export const relative = (from: string, to: string) => {
  if (to.startsWith(from)) {
    const next = to[from.length];
    if (next === '/') return to.substring(from.length + 1);
    if (next === undefined) return '.';
  }
  const result = path.relative(from, to);
  return isWin ? toPosix(result) : result || '.';
};

export const isSameOrAncestor = (ancestor: string, path: string) =>
  path === ancestor || (path.startsWith(ancestor) && (ancestor.endsWith('/') || path[ancestor.length] === '/'));

export const toAbsolute = (id: string, base: string) => (isAbsolute(id) ? id : join(base, id));
