import { DEFAULT_CATALOG } from './util/catalog.ts';

function matchesKey(line: string, indent: string, key: string) {
  return (
    line.startsWith(`${indent}${key}:`) ||
    line.startsWith(`${indent}"${key}":`) ||
    line.startsWith(`${indent}'${key}':`)
  );
}

export function isGroupedEntriesKey(line: string, indent: string) {
  if (!matchesKey(line, indent, 'entries')) return false;
  const value = line.slice(line.indexOf(':') + 1).trim();
  return value === '' || value === '{}' || value.startsWith('#');
}

const BLANK_OR_COMMENT = /^\s*(#|$)/;

export class YamlCatalogPeeker {
  private lines: string[] = [];
  private sections: Record<string, number> = {};
  private groupedCatalog = false;
  private ready = false;
  private fileContent: string;

  constructor(fileContent: string) {
    this.fileContent = fileContent;
  }

  private init() {
    this.lines = this.fileContent.split('\n');
    for (let i = 0; i < this.lines.length; i++) {
      const line = this.lines[i];
      if (line.startsWith('catalog:')) {
        this.sections.catalog = i;
      } else if (line.startsWith('catalogs:')) {
        this.sections.catalogs = i;
      } else if (line.startsWith('overrides:')) {
        this.sections.overrides = i;
      }
    }
    const startLine = this.sections.catalog;
    if (typeof startLine !== 'undefined') {
      for (let i = startLine + 1; i < this.lines.length; i++) {
        const line = this.lines[i];
        if (BLANK_OR_COMMENT.test(line)) continue;
        if (!line.startsWith('  ')) break;
        if (isGroupedEntriesKey(line, '  ')) {
          this.groupedCatalog = true;
          break;
        }
      }
    }
    this.ready = true;
  }

  public getLocation(parentSymbol: string, symbol: string) {
    if (!this.ready) this.init();

    const isDefault = parentSymbol === DEFAULT_CATALOG;
    const startLine = this.sections[isDefault ? 'catalog' : 'catalogs'];

    if (typeof startLine === 'undefined') return;

    if (isDefault) {
      const indent = this.groupedCatalog ? '    ' : '  ';
      let inEntries = !this.groupedCatalog;
      for (let i = startLine + 1; i < this.lines.length; i++) {
        const line = this.lines[i];
        if (BLANK_OR_COMMENT.test(line)) continue;
        if (!line.startsWith('  ')) break;
        if (this.groupedCatalog) {
          if (isGroupedEntriesKey(line, '  ')) {
            inEntries = true;
            continue;
          }
          if (!inEntries || !line.startsWith(indent)) continue;
        }
        if (matchesKey(line, indent, symbol)) {
          return { line: i + 1, col: line.indexOf(symbol) + 1 };
        }
      }
    } else {
      let inTargetCatalog = false;
      for (let i = startLine + 1; i < this.lines.length; i++) {
        const line = this.lines[i];
        if (BLANK_OR_COMMENT.test(line)) continue;
        if (!line.startsWith('  ')) break;

        if (matchesKey(line, '  ', parentSymbol)) {
          inTargetCatalog = true;
        } else if (inTargetCatalog) {
          if (!line.startsWith('    ')) {
            inTargetCatalog = false;
            continue;
          }
          if (matchesKey(line, '    ', symbol)) {
            return { line: i + 1, col: line.indexOf(symbol) + 1 };
          }
        }
      }
    }
  }

  public getOverrideCatalogReferenceLocation(selector: string) {
    if (!this.ready) this.init();

    const startLine = this.sections.overrides;
    if (typeof startLine === 'undefined') return;

    for (let i = startLine + 1; i < this.lines.length; i++) {
      const line = this.lines[i];
      if (BLANK_OR_COMMENT.test(line)) continue;
      if (!line.startsWith('  ')) break;
      if (matchesKey(line, '  ', selector)) return { line: i + 1, col: line.indexOf(selector) + 1 };
    }
  }
}
