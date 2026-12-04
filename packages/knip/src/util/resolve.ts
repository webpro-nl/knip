import { ResolverFactory } from 'oxc-resolver';
import { DEFAULT_EXTENSIONS, DTS_EXTENSIONS } from '../constants.ts';
import { timerify } from './Performance.ts';
import { toPosix } from './path.ts';

export const extensionAlias: Record<string, string[]> = {
  '.js': ['.js', '.ts', '.tsx', '.d.ts'],
  '.jsx': ['.jsx', '.tsx'],
  '.mjs': ['.mjs', '.mts', '.d.mts'],
  '.cjs': ['.cjs', '.cts', '.d.cts'],
};

const resolverInstances: ResolverFactory[] = [];

const declarationResolver = new ResolverFactory({
  extensions: [...DTS_EXTENSIONS, ...DEFAULT_EXTENSIONS],
  extensionAlias: {
    '.ts': ['.d.ts', '.ts'],
    '.mts': ['.d.mts', '.mts'],
    '.cts': ['.d.cts', '.cts'],
    '.js': ['.d.ts', '.js'],
    '.mjs': ['.d.mts', '.mjs'],
    '.cjs': ['.d.cts', '.cjs'],
  },
  conditionNames: ['types', 'import', 'require', 'node', 'default'],
  nodePath: false,
});

resolverInstances.push(declarationResolver);

const packageManifestResolver = new ResolverFactory({
  extensions: ['.json'],
  exportsFields: [],
  nodePath: false,
});

resolverInstances.push(packageManifestResolver);

export const resolvePackageFilePath = (specifier: string, baseDir: string) => {
  const resolved = packageManifestResolver.sync(baseDir, specifier);
  if (resolved.path) return toPosix(resolved.path);
};

export const resolvePackageManifestPath = (packageName: string, baseDir: string) =>
  resolvePackageFilePath(`${packageName}/package.json`, baseDir);

const expandExtensionAlias = (extensions: string[], moduleSuffixes: string[]): Record<string, string[]> => {
  const result: Record<string, string[]> = {};
  for (const [ext, targets] of Object.entries(extensionAlias)) {
    result[ext] = moduleSuffixes.flatMap(suffix => targets.map(target => `${suffix}${target}`));
  }
  for (const ext of extensions) {
    if (ext in result || ext.startsWith('.d.')) continue;
    result[ext] = moduleSuffixes.map(suffix => `${suffix}${ext}`);
  }
  return result;
};

const createSyncModuleResolver = (extensions: string[], tsConfigFile?: string, moduleSuffixes?: string[]) => {
  const suffixes = moduleSuffixes?.some(Boolean) ? [...new Set(moduleSuffixes)] : undefined;
  const baseOptions = {
    extensions: suffixes ? suffixes.flatMap(suffix => extensions.map(ext => `${suffix}${ext}`)) : extensions,
    extensionAlias: suffixes ? expandExtensionAlias(extensions, suffixes) : extensionAlias,
    conditionNames: ['require', 'import', 'node', 'default'],
    nodePath: false,
  };
  const resolver = new ResolverFactory({
    tsconfig: tsConfigFile ? { configFile: tsConfigFile, references: 'auto' } : 'auto',
    ...baseOptions,
  });
  const fallbackResolver = new ResolverFactory({
    ...baseOptions,
    conditionNames: ['require', 'import', 'browser', 'default'],
  });

  resolverInstances.push(resolver, fallbackResolver);

  return function resolveSync(specifier: string, basePath: string) {
    const resolved = resolver.resolveFileSync(basePath, specifier);
    if (resolved.path) return toPosix(resolved.path);
    if (resolved.error) {
      const fallback = fallbackResolver.resolveFileSync(basePath, specifier);
      if (fallback.path) return toPosix(fallback.path);
    }
  };
};

const resolveModuleSync = createSyncModuleResolver([...DEFAULT_EXTENSIONS, ...DTS_EXTENSIONS, '.json', '.jsonc']);

/**
 * Default module resolver (no custom extensions or path aliases).
 */
export const _resolveModuleSync = timerify(resolveModuleSync, 'resolveModuleSync');

const resolveDeclarationSync = (specifier: string, containingFile: string) => {
  const result = declarationResolver.resolveFileSync(containingFile, specifier);
  if (!result.path) return;
  return {
    path: toPosix(result.path),
    packageJsonPath: result.packageJsonPath ? toPosix(result.packageJsonPath) : undefined,
  };
};

export const _resolveDeclarationSync = timerify(resolveDeclarationSync, 'resolveDeclarationSync');

export const _createSyncModuleResolver = (extensions: string[], tsConfigFile?: string, moduleSuffixes?: string[]) =>
  timerify(createSyncModuleResolver(extensions, tsConfigFile, moduleSuffixes), 'resolveModuleSync');

const createSyncResolver = (extensions: string[]) => {
  const resolver = new ResolverFactory({
    extensions,
    conditionNames: ['require', 'import', 'node', 'default'],
    nodePath: false,
  });

  resolverInstances.push(resolver);

  return function resolveSync(specifier: string, baseDir: string) {
    const resolved = resolver.sync(baseDir, specifier);
    if (resolved.path) return toPosix(resolved.path);
  };
};

export function clearResolverCache() {
  for (const resolver of resolverInstances) resolver.clearCache();
}

const resolveSync = createSyncResolver([...DEFAULT_EXTENSIONS, '.json', '.jsonc']);

/**
 * Resolver for everything outside the realm of TS module resolution.
 * That's everything coming directly from package.json, scripts and plugins
 * that's an `Input` except those of type `entry` or `project`.
 */
export const _resolveSync = timerify(resolveSync);
