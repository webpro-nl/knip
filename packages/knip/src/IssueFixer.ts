import { readFile, rm, writeFile } from 'node:fs/promises';
import type { Fixes } from './types/exports.ts';
import type { Counters, Issues, IssueType } from './types/issues.ts';
import { DEFAULT_CATALOG, getCatalogPackages } from './util/catalog.ts';
import type { MainOptions } from './util/create-options.ts';
import { debugLogArray, debugLogObject } from './util/debug.ts';
import { load, save } from './util/package-json.ts';
import { extname, join } from './util/path.ts';
import { keepModuleMarker, removeExport } from './util/remove-export.ts';
import { isGroupedEntriesKey } from './YamlCatalogPeeker.ts';

export const fix = async (issues: Issues, counters: Counters, options: MainOptions) => {
  const fixer = new IssueFixer(options);
  const touchedFiles = await fixer.fixIssues(issues);

  for (const type in issues) {
    const group = issues[type as IssueType];
    if (group instanceof Set) continue;
    const counterType = (type === '_files' ? 'files' : type) as IssueType;
    for (const filePath in group)
      for (const key in group[filePath]) if (group[filePath][key].isFixed) counters[counterType]--;
  }

  if (options.isFormat) {
    const { formatly } = await import('formatly');
    const report = await formatly(Array.from(touchedFiles));
    if (report.ran && report.result.runner !== 'dry-run' && report.result.code === 0) {
      debugLogArray('*', `Formatted files using ${report.formatter.name} (${report.formatter.runner})`, touchedFiles);
    } else {
      debugLogObject('*', 'Formatting files failed', report);
    }
  }
};

class IssueFixer {
  options: MainOptions;

  constructor(options: MainOptions) {
    this.options = options;
  }

  public async fixIssues(issues: Issues) {
    const touchedFiles = new Set<string>();
    await this.removeUnusedFiles(issues);
    for (const filePath of await this.removeUnusedExports(issues)) touchedFiles.add(filePath);
    for (const filePath of await this.removeUnusedDependencies(issues)) touchedFiles.add(filePath);
    for (const filePath of await this.removeUnusedCatalogEntries(issues)) touchedFiles.add(filePath);
    return touchedFiles;
  }

  private async removeUnusedFiles(issues: Issues) {
    if (!this.options.isFixFiles) return;

    for (const issue of Object.values(issues.files).flatMap(Object.values)) {
      await rm(issue.filePath);
      issue.isFixed = true;
    }
  }

  private async removeUnusedExports(issues: Issues) {
    const touchedFiles = new Set<string>();

    const types = [
      ...(this.options.isFixUnusedTypes ? (['types', 'nsTypes', 'enumMembers', 'namespaceMembers'] as const) : []),
      ...(this.options.isFixUnusedExports ? (['exports', 'nsExports'] as const) : []),
    ];

    if (types.length === 0) return touchedFiles;

    const allFixes = new Map<string, Fixes>();

    for (const type of types) {
      for (const [filePath, issueMap] of Object.entries(issues[type])) {
        const fixes = allFixes.get(filePath) ?? [];
        for (const issue of Object.values(issueMap)) fixes.push(...issue.fixes);
        allFixes.set(filePath, fixes);
      }
    }

    for (const [filePath, fixes] of allFixes) {
      if (fixes.length === 0) continue;
      const absFilePath = join(this.options.cwd, filePath);
      const originalSource = await readFile(absFilePath, 'utf-8');
      const disjointFixes: Fixes = [];
      for (const fix of fixes.sort((a, b) => a[0] - b[0] || b[1] - a[1])) {
        if (fix[0] >= (disjointFixes.at(-1)?.[1] ?? 0)) disjointFixes.push(fix);
      }
      const sourceFileText = keepModuleMarker(
        originalSource,
        disjointFixes.reduceRight(
          (text, [start, end, flags]) => removeExport({ text, start, end, flags }),
          originalSource
        )
      );

      await writeFile(absFilePath, sourceFileText);

      touchedFiles.add(absFilePath);

      for (const type of types) {
        const issueMap = issues[type]?.[filePath];
        if (issueMap) for (const issue of Object.values(issueMap)) if (issue.fixes.length > 0) issue.isFixed = true;
      }
    }

    return touchedFiles;
  }

  private async removeUnusedDependencies(issues: Issues) {
    const touchedFiles = new Set<string>();
    if (!this.options.isFixDependencies) return touchedFiles;

    const filePaths = new Set([...Object.keys(issues.dependencies), ...Object.keys(issues.devDependencies)]);

    for (const filePath of filePaths) {
      const absFilePath = join(this.options.cwd, filePath);
      const pkg = await load(absFilePath);
      let changed = false;

      const removeDependencies = (key: 'dependencies' | 'devDependencies') => {
        const deps = pkg[key];
        const issueMap = issues[key][filePath];
        if (!deps || !issueMap) return;
        for (const dependency in issueMap) {
          const issue = issueMap[dependency];
          if (issue.isFixable === false) continue;
          delete deps[dependency];
          issue.isFixed = true;
          changed = true;
        }
      };

      removeDependencies('dependencies');
      removeDependencies('devDependencies');

      if (!changed) continue;
      await save(absFilePath, pkg);
      touchedFiles.add(absFilePath);
    }

    return touchedFiles;
  }

  private async removeUnusedCatalogEntries(issues: Issues) {
    const touchedFiles = new Set<string>();
    if (!this.options.isFixCatalog) return touchedFiles;

    const filePaths = new Set(Object.keys(issues.catalog));

    for (const filePath of filePaths) {
      if (['.yml', '.yaml'].includes(extname(filePath))) {
        const absFilePath = join(this.options.cwd, filePath);
        const fileContent = await readFile(absFilePath, 'utf-8');
        const lines = fileContent.split('\n');
        const { catalog, catalogs } = this.options.catalog.find(source => source.filePath === absFilePath) ?? {};
        const packages = getCatalogPackages(catalog);
        let groupedRemaining = packages && packages !== catalog ? Object.keys(packages).length : 0;
        const remaining = new Map<string, number>();
        const remove = new Set<number>();

        for (const issue of Object.values(issues.catalog[filePath])) {
          const line = issue.fixes[0]?.[0];
          if (!line) continue;
          issue.isFixed = true;
          const name = issue.parentSymbol;
          if (name === DEFAULT_CATALOG) {
            if (groupedRemaining > 0 && --groupedRemaining === 0) {
              for (let i = line - 2; i >= 0; i--) {
                if (!isGroupedEntriesKey(lines[i], '  ')) continue;
                lines[i] = lines[i].replace(':', ': {}');
                break;
              }
            }
          } else if (name) {
            const count = remaining.get(name) ?? Object.keys(catalogs?.[name] ?? {}).length;
            if (count === 1) {
              lines[line - 1] = lines[line - 1].replace(/\S.*/, '{}');
              continue;
            }
            remaining.set(name, count - 1);
          }
          remove.add(line);
        }

        const keep = (_: string, i: number) => !remove.has(i + 1);
        await writeFile(absFilePath, lines.filter(keep).join('\n'));
        touchedFiles.add(filePath);
      } else {
        const absFilePath = join(this.options.cwd, filePath);
        const pkg = await load(absFilePath);
        const catalog = pkg.catalog || (!Array.isArray(pkg.workspaces) && pkg.workspaces?.catalog);
        const catalogs = pkg.catalogs || (!Array.isArray(pkg.workspaces) && pkg.workspaces?.catalogs);

        for (const [key, issue] of Object.entries(issues.catalog[filePath])) {
          if (issue.parentSymbol === DEFAULT_CATALOG) {
            const packages = getCatalogPackages(catalog);
            if (packages) {
              delete packages[issue.symbol];
              issues.catalog[filePath][key].isFixed = true;
            }
          } else {
            if (catalogs && issue.parentSymbol) {
              delete catalogs[issue.parentSymbol][issue.symbol];
              issues.catalog[filePath][key].isFixed = true;
            }
          }
        }

        await save(absFilePath, pkg);

        touchedFiles.add(absFilePath);
      }
    }

    return touchedFiles;
  }
}
