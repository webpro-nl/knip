import { readFileSync } from 'node:fs';
import type { BindingPattern, BindingRestElement, Declaration, Statement } from 'oxc-parser';
import { _parseFile } from '../../typescript/ast-nodes.ts';
import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, Resolve, ResolveConfig } from '../../types/config.ts';
import { findFileWithExtensions, isDirectory, isFile } from '../../util/fs.ts';
import { _glob } from '../../util/glob.ts';
import { type Input, toConfig, toEntryPath } from '../../util/input.ts';
import type { ParsedArgs } from '../../util/parse-args.ts';
import { dirname, join, toAbsolute } from '../../util/path.ts';
import { hasDependency, load } from '../../util/plugin.ts';
import type { WranglerConfig } from './types.ts';

// https://developers.cloudflare.com/workers/wrangler/configuration/
// https://developers.cloudflare.com/workers/wrangler/custom-builds/
// https://developers.cloudflare.com/pages/functions/routing/
// https://developers.cloudflare.com/pages/functions/advanced-mode/
// https://github.com/cloudflare/workers-sdk/blob/41bacf7ce166b2151c858e06289d1711e41e4ff9/packages/wrangler/src/deployment-bundle/run-custom-build.ts
// https://github.com/cloudflare/workers-sdk/blob/08a05ac52c85244dbb5c5cf12bc057355bf6e63a/packages/pages-functions/src/routing/filepath-routing.ts
// https://github.com/cloudflare/workers-sdk/blob/08a05ac52c85244dbb5c5cf12bc057355bf6e63a/packages/wrangler/src/pages/dev.ts

const title = 'Wrangler';

const enablers = ['wrangler'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const configExtensions = ['.json', '.jsonc', '.toml'];

const config = [`wrangler.{${configExtensions.map(ext => ext.slice(1)).join(',')}}`];

const pagesFunctionsGlob = '**/*.{mjs,js,ts,tsx,jsx}';
const pagesHandlerExport = /^onRequest(Get|Post|Put|Patch|Delete|Options|Head)?$/;

const collectPatternNames = (pattern: BindingPattern | BindingRestElement, names: Set<string>) => {
  if (pattern.type === 'Identifier') {
    names.add(pattern.name);
  } else if (pattern.type === 'AssignmentPattern') {
    collectPatternNames(pattern.left, names);
  } else if (pattern.type === 'RestElement') {
    collectPatternNames(pattern.argument, names);
  } else if (pattern.type === 'ArrayPattern') {
    for (const el of pattern.elements) {
      if (el) collectPatternNames(el, names);
    }
  } else if (pattern.type === 'ObjectPattern') {
    for (const prop of pattern.properties) {
      if (prop.type === 'RestElement') collectPatternNames(prop.argument, names);
      else collectPatternNames(prop.value, names);
    }
  }
};

const collectDeclarationBindings = (decl: Declaration, valueNames: Set<string>, typeOnlyNames: Set<string>) => {
  if (decl.type === 'TSTypeAliasDeclaration' || decl.type === 'TSInterfaceDeclaration') {
    typeOnlyNames.add(decl.id.name);
  } else if (decl.type === 'VariableDeclaration') {
    const target = decl.declare ? typeOnlyNames : valueNames;
    for (const item of decl.declarations) collectPatternNames(item.id, target);
  } else if (
    decl.type === 'FunctionDeclaration' ||
    decl.type === 'ClassDeclaration' ||
    decl.type === 'TSEnumDeclaration'
  ) {
    if (decl.id?.name) (decl.declare ? typeOnlyNames : valueNames).add(decl.id.name);
  } else if (decl.type === 'TSModuleDeclaration' && decl.id.type === 'Identifier') {
    (decl.declare ? typeOnlyNames : valueNames).add(decl.id.name);
  }
};

const collectStatementBindings = (stmt: Statement, valueNames: Set<string>, typeOnlyNames: Set<string>) => {
  if (stmt.type === 'ImportDeclaration') {
    const isTypeImport = stmt.importKind === 'type';
    for (const spec of stmt.specifiers) {
      const isSpecType = isTypeImport || (spec.type === 'ImportSpecifier' && spec.importKind === 'type');
      (isSpecType ? typeOnlyNames : valueNames).add(spec.local.name);
    }
  } else if (stmt.type === 'ExportNamedDeclaration') {
    if (stmt.declaration) collectDeclarationBindings(stmt.declaration, valueNames, typeOnlyNames);
  } else if (
    stmt.type === 'TSTypeAliasDeclaration' ||
    stmt.type === 'TSInterfaceDeclaration' ||
    stmt.type === 'VariableDeclaration' ||
    stmt.type === 'FunctionDeclaration' ||
    stmt.type === 'ClassDeclaration' ||
    stmt.type === 'TSEnumDeclaration' ||
    stmt.type === 'TSModuleDeclaration'
  ) {
    collectDeclarationBindings(stmt, valueNames, typeOnlyNames);
  }
};

const hasPagesHandlerExport = (filePath: string): boolean => {
  try {
    const sourceText = readFileSync(filePath, 'utf8');
    const { module, program } = _parseFile(filePath, sourceText);
    const valueNames = new Set<string>();
    const typeOnlyNames = new Set<string>();
    for (const stmt of program.body) collectStatementBindings(stmt, valueNames, typeOnlyNames);

    for (const exp of module.staticExports) {
      for (const entry of exp.entries) {
        if (
          entry.isType ||
          entry.exportName.kind !== 'Name' ||
          !entry.exportName.name ||
          !pagesHandlerExport.test(entry.exportName.name)
        ) {
          continue;
        }
        if (
          entry.moduleRequest === null &&
          entry.localName.kind === 'Name' &&
          entry.localName.name &&
          typeOnlyNames.has(entry.localName.name) &&
          !valueNames.has(entry.localName.name)
        ) {
          continue;
        }
        return true;
      }
    }
  } catch {}
  return false;
};

const getFunctionsEntries = (functionsDir: string): Input[] => {
  if (!isDirectory(functionsDir)) return [];
  const entries: Input[] = [];
  for (const filePath of _glob({ cwd: functionsDir, patterns: [pagesFunctionsGlob] })) {
    if (hasPagesHandlerExport(filePath)) {
      entries.push(toEntryPath(filePath, { production: true }));
    }
  }
  return entries;
};

const getPagesEntries = (dir: string, outputDir?: string, scriptPath = '_worker.js'): Input[] => {
  if (outputDir) {
    const workerPath = toAbsolute(scriptPath, toAbsolute(outputDir, dir));
    if (isFile(workerPath)) {
      return [toEntryPath(workerPath, { production: true })];
    }
    if (isDirectory(workerPath)) {
      const indexPath = join(workerPath, 'index.js');
      return isFile(indexPath) ? [toEntryPath(indexPath, { production: true })] : [];
    }
  }

  return getFunctionsEntries(join(dir, 'functions'));
};

const getEffectiveCwd = (parsed: ParsedArgs, cwd: string) =>
  typeof parsed.cwd === 'string' && parsed.cwd && !parsed.cwd.includes('$') ? toAbsolute(parsed.cwd, cwd) : cwd;

const getCleanString = (value: unknown): string | undefined =>
  typeof value === 'string' && value && !value.includes('$') ? value : undefined;

const resolveConfig: ResolveConfig<WranglerConfig> = async (config, options) => {
  const inputs: Input[] = (config.main ? [config.main] : []).map(id => toEntryPath(id, { production: true }));
  const build = config.build;
  if (build?.command) {
    const cwd = build.cwd ? toAbsolute(build.cwd, options.cwd) : options.cwd;
    for (const input of options.getInputsFromScripts(build.command, { optionalBinaries: true, cwd }))
      inputs.push({ ...input, dir: input.dir ?? cwd });
  }
  return inputs;
};

const resolve: Resolve = async options => {
  const configFiles = new Set<string>(_glob({ cwd: options.cwd, patterns: options.config.config ?? config }));
  const dirsWithCliOverride = new Set<string>();
  const dirsWithConfigPagesCmd = new Set<string>();
  const scriptPathsWithoutDir = new Map<string, Set<string>>();
  const entries: Input[] = [];

  for (const { args, cwd } of options.configArgs ?? []) {
    if (args.help || args.version) continue;
    const effectiveCwd = getEffectiveCwd(args, cwd);
    if (args.config !== undefined) {
      for (const cfg of [args.config].flat()) {
        const cleanCfg = getCleanString(cfg);
        if (cleanCfg) configFiles.add(toAbsolute(cleanCfg, effectiveCwd));
      }
    } else if (effectiveCwd !== cwd) {
      const configFile = findFileWithExtensions(join(effectiveCwd, 'wrangler'), configExtensions);
      if (configFile) configFiles.add(configFile);
    }

    if (args._[0] === 'pages') {
      if (args._[1] === 'functions' && args._[2] === 'build') {
        const functionsDir = toAbsolute(getCleanString(args._[3]) ?? 'functions', effectiveCwd);
        entries.push(...getFunctionsEntries(functionsDir));
      } else if (args._[1] === 'dev' || args._[1] === 'deploy') {
        const cliOutputDir = getCleanString(args._[2]);
        const scriptPath = args._[1] === 'dev' ? getCleanString(args['script-path']) : undefined;
        const hasConfig =
          args.config !== undefined ||
          Boolean(findFileWithExtensions(join(effectiveCwd, 'wrangler'), configExtensions));
        if (cliOutputDir) {
          dirsWithCliOverride.add(effectiveCwd);
          entries.push(...getPagesEntries(effectiveCwd, cliOutputDir, scriptPath ?? '_worker.js'));
        } else if (scriptPath) {
          dirsWithCliOverride.add(effectiveCwd);
          if (hasConfig) {
            let paths = scriptPathsWithoutDir.get(effectiveCwd);
            if (!paths) {
              paths = new Set<string>();
              scriptPathsWithoutDir.set(effectiveCwd, paths);
            }
            paths.add(scriptPath);
          } else {
            entries.push(...getPagesEntries(effectiveCwd, '.', scriptPath));
          }
        } else if (hasConfig) {
          dirsWithConfigPagesCmd.add(effectiveCwd);
        } else {
          entries.push(...getPagesEntries(effectiveCwd, args._[1] === 'dev' ? '.' : undefined));
        }
      }
    }
  }

  for (const configFile of configFiles) {
    try {
      const cfg: WranglerConfig | undefined = await load(configFile);
      if (typeof cfg?.pages_build_output_dir !== 'string') continue;
      const configDir = dirname(configFile);
      const customScriptPaths = scriptPathsWithoutDir.get(configDir);
      if (customScriptPaths) {
        for (const scriptPath of customScriptPaths) {
          entries.push(...getPagesEntries(configDir, cfg.pages_build_output_dir, scriptPath));
        }
      }
      if (!dirsWithCliOverride.has(configDir) || dirsWithConfigPagesCmd.has(configDir)) {
        entries.push(...getPagesEntries(configDir, cfg.pages_build_output_dir));
      }
    } catch {}
  }

  return entries;
};

const args: Args = {
  string: [
    'config',
    'cwd',
    'env',
    'project-name',
    'branch',
    'commit-hash',
    'commit-message',
    'compatibility-date',
    'compatibility-flags',
    'compatibility-flag',
    'ip',
    'port',
    'inspector-port',
    'proxy',
    'script-path',
    'binding',
    'kv',
    'd1',
    'do',
    'r2',
    'outfile',
    'outdir',
    'output-config-path',
    'build-metadata-path',
    'project-directory',
    'output-routes-path',
    'fallback-service',
    'build-output-directory',
  ],
  alias: { config: ['c'], env: ['e'], binding: ['b'], kv: ['k'], do: ['o'] },
  passToConfig: true,
  resolveInputs: (parsed, { cwd }) => {
    if (parsed.help || parsed.version) return [];
    const effectiveCwd = getEffectiveCwd(parsed, cwd);
    const inputs: Input[] = [];
    if (parsed.config !== undefined) {
      for (const cfg of [parsed.config].flat()) {
        const cleanCfg = getCleanString(cfg);
        if (cleanCfg) inputs.push(toConfig('wrangler', toAbsolute(cleanCfg, effectiveCwd)));
      }
    } else if (effectiveCwd !== cwd) {
      const configFile = findFileWithExtensions(join(effectiveCwd, 'wrangler'), configExtensions);
      if (configFile) inputs.push(toConfig('wrangler', configFile));
    }
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  resolveConfig,
  resolve,
  args,
};

export default plugin;
