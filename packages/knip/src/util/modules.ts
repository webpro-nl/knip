import { readFileSync } from 'node:fs';
import { DT_SCOPE, PROTOCOLS } from '../constants.ts';
import { isAbsolute, isInNodeModules, join, toPosix } from './path.ts';

export const getPackageNameFromModuleSpecifier = (specifier: string) => {
  if (!isStartsLikePackageName(specifier) && !isTildePackageName(specifier)) return;
  let start = 0;
  if (specifier.charCodeAt(0) === 64) {
    const slash = specifier.indexOf('/', 1);
    if (slash === -1) return specifier;
    start = slash + 1;
  }
  for (let i = start; i < specifier.length; i++) {
    const ch = specifier.charCodeAt(i);
    if (ch === 47 || ch === 64) return specifier.slice(0, i);
  }
  return specifier;
};

const lastPackageNameMatch = /(?<=node_modules\/)(@[^/]+\/[^/]+|[^/]+)/g;
const yarnPnpmStorePackageRoot = /^(.*\/node_modules\/\.store\/[^/]+\/package)(?:\/|$)/;
const yarnPnpmStoreNameCache = new Map<string, string | undefined>();

const getPackageNameFromYarnPnpmStore = (posixPath: string): string | undefined => {
  const match = posixPath.match(yarnPnpmStorePackageRoot);
  if (!match) return;
  const root = match[1];
  if (yarnPnpmStoreNameCache.has(root)) return yarnPnpmStoreNameCache.get(root);
  let name: string | undefined;
  try {
    name = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name;
  } catch {}
  yarnPnpmStoreNameCache.set(root, name);
  return name;
};

export const getPackageNameFromFilePath = (value: string) => {
  const name = value.startsWith('file://') ? value.slice(7) : value;
  if (isInNodeModulesBin(name)) return extractBinary(name);
  const posixPath = toPosix(name);
  const match = posixPath.match(lastPackageNameMatch);
  if (match) {
    const last = match[match.length - 1];
    return last === '.store' ? (getPackageNameFromYarnPnpmStore(posixPath) ?? last) : last;
  }
  return name;
};

export const getPackageNameFromSpecifier = (specifier: string) =>
  isInNodeModules(specifier) ? getPackageNameFromFilePath(specifier) : getPackageNameFromModuleSpecifier(specifier);

const isPackageNameStart = (ch: number) => (ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122) || (ch >= 48 && ch <= 57);
const isPackageScopeStart = (ch: number) => isPackageNameStart(ch) || ch === 46 || ch === 95 || ch === 126;
export const isStartsLikePackageName = (specifier: string) => {
  const ch = specifier.charCodeAt(0);
  return ch === 64
    ? isPackageScopeStart(specifier.charCodeAt(1))
    : isPackageNameStart(ch) && specifier.charCodeAt(1) !== 58;
};
const isTildePackageName = (specifier: string) =>
  specifier.charCodeAt(0) === 126 && isPackageNameStart(specifier.charCodeAt(1));

export const stripVersionFromSpecifier = (specifier: string) => specifier.replace(/(\S+)@.*/, '$1');

export const isInNodeModulesBin = (value: string) => value.includes('node_modules/.bin/');

export const isRelativeNodeModulesBin = (value: string) => /^(?:\.\.?\/)*node_modules\/\.bin\//.test(value);

const stripNodeModulesFromPath = (command: string) => command.replace(/(?:\.{0,2}\/)*node_modules\//, '');

export const extractBinary = (command: string) =>
  stripVersionFromSpecifier(
    stripNodeModulesFromPath(command)
      .replace(/^(\.bin\/)/, '')
      .replace(/\$\(npm bin\)\/(\w+)/, '$1') // Removed in npm v9
  );

export const isValidBinary = (str: string) => !/[*:!()]/.test(str);

// `module.builtinModules` without `node:` from Node.js 20 to 26 (core modules added since Node.js 18 are `node:`-only)
const NODE_BUILTIN_MODULES = new Set([
  '_http_agent',
  '_http_client',
  '_http_common',
  '_http_incoming',
  '_http_outgoing',
  '_http_server',
  '_stream_duplex',
  '_stream_passthrough',
  '_stream_readable',
  '_stream_transform',
  '_stream_wrap',
  '_stream_writable',
  '_tls_common',
  '_tls_wrap',
  'assert',
  'assert/strict',
  'async_hooks',
  'buffer',
  'child_process',
  'cluster',
  'console',
  'constants',
  'crypto',
  'dgram',
  'diagnostics_channel',
  'dns',
  'dns/promises',
  'domain',
  'events',
  'fs',
  'fs/promises',
  'http',
  'http2',
  'https',
  'inspector',
  'inspector/promises',
  'module',
  'net',
  'os',
  'path',
  'path/posix',
  'path/win32',
  'perf_hooks',
  'process',
  'punycode',
  'querystring',
  'readline',
  'readline/promises',
  'repl',
  'stream',
  'stream/consumers',
  'stream/promises',
  'stream/web',
  'string_decoder',
  'sys',
  'timers',
  'timers/promises',
  'tls',
  'trace_events',
  'tty',
  'url',
  'util',
  'util/types',
  'v8',
  'vm',
  'wasi',
  'worker_threads',
  'zlib',
]);

export const isBuiltin = (specifier: string) => specifier.startsWith('node:') || NODE_BUILTIN_MODULES.has(specifier);

export const hasProtocol = (specifier: string) => {
  const colon = specifier.indexOf(':');
  return colon > 0 && PROTOCOLS.has(specifier.slice(0, colon));
};

export const isDefinitelyTyped = (packageName: string) => packageName.startsWith(`${DT_SCOPE}/`);

export const getDefinitelyTypedFor = (packageName: string) => {
  if (isDefinitelyTyped(packageName)) return packageName;
  if (packageName.startsWith('@')) return [DT_SCOPE, packageName.slice(1).replace('/', '__')].join('/');
  return [DT_SCOPE, packageName].join('/');
};

export const getPackageFromDefinitelyTyped = (typedDependency: string) => {
  if (typedDependency.includes('__')) {
    const [scope, packageName] = typedDependency.split('__');
    return `@${scope}/${packageName}`;
  }
  return typedDependency;
};

const CHAR_EXCLAMATION = 33; // '!'
const CHAR_DASH = 45; // '-'
const CHAR_SLASH = 47; // '/'
const CHAR_COLON = 58; // ':'
const CHAR_HASH = 35; // '#'
const CHAR_QUESTION = 63; // '?'

// Strip `?search` and other proprietary directives from the specifier (e.g. https://webpack.js.org/concepts/loaders/)
export const sanitizeSpecifier = (specifier: string) => {
  if (isAbsolute(specifier) || specifier.charCodeAt(0) === CHAR_COLON) return specifier;
  const isSubpathImport = specifier.charCodeAt(0) === CHAR_HASH;
  const len = specifier.length;
  let start = 0;
  let end = len;
  let colon = -1;
  let hasSlash = false;
  for (let i = 0; i < len; i++) {
    const ch = specifier.charCodeAt(i);
    if (i === start && (ch === CHAR_EXCLAMATION || ch === CHAR_DASH)) {
      start++;
      continue;
    }
    if (ch === CHAR_SLASH && colon === -1) {
      hasSlash = true;
    }
    if (colon === -1 && ch === CHAR_COLON && !hasSlash && !isSubpathImport) {
      colon = i;
    }
    if (ch === CHAR_EXCLAMATION || ch === CHAR_QUESTION || (ch === CHAR_HASH && i > start)) {
      end = i;
      break;
    }
  }
  if (colon === -1) return specifier.slice(start, end);
  const protocol = specifier.slice(start, colon);
  return PROTOCOLS.has(protocol) ? specifier : protocol;
};

export const getSubpathImport = (specifier: string) => {
  if (!specifier.includes('#')) return;
  const sanitized = sanitizeSpecifier(specifier);
  if (sanitized.charCodeAt(0) === CHAR_HASH) return sanitized;
};
