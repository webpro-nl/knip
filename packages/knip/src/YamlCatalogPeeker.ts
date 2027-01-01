import { DEFAULT_CATALOG } from './util/catalog.ts';

function matchesKey(line: string, indent: string, key: string) {
  return (
    line.startsWith(`${indent}${key}:`) ||
    line.startsWith(`${indent}"${key}":`) ||
    line.startsWith(`${indent}'${key}':`)
  );
}

const BLANK_OR_COMMENT = /^\s*(#|$)/;

export class YamlCatalogPeeker {
  private lines: string[] = [];
  private sections: Record<string, number> = {};
  private ready = false;
  private fileContent: string;
  private isGrouped: boolean;

  constructor(fileContent: string, isGrouped = false) {
    this.fileContent = fileContent;
    this.isGrouped = isGrouped;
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
    this.ready = true;
  }

  public getLocation(parentSymbol: string, symbol: string) {
    if (!this.ready) this.init();

    const isTopLevel = parentSymbol === DEFAULT_CATALOG && this.sections.catalog !== undefined;
    const startLine = this.sections[isTopLevel ? 'catalog' : 'catalogs'];

    if (typeof startLine === 'undefined') return;

    if (isTopLevel && !this.isGrouped) {
      for (let i = startLine + 1; i < this.lines.length; i++) {
        const line = this.lines[i];
        if (BLANK_OR_COMMENT.test(line)) continue;
        if (!line.startsWith('  ')) break;
        if (matchesKey(line, '  ', symbol)) {
          return { line: i + 1, col: line.indexOf(symbol) + 1 };
        }
      }
    } else {
      const catalogKey = isTopLevel ? 'entries' : parentSymbol;
      let inTargetCatalog = false;
      for (let i = startLine + 1; i < this.lines.length; i++) {
        const line = this.lines[i];
        if (BLANK_OR_COMMENT.test(line)) continue;
        if (!line.startsWith('  ')) break;

        if (matchesKey(line, '  ', catalogKey)) {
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
      if (matchesKey(line, '  ', selector) || matchesKey(line, '    ', selector))
        return { line: i + 1, col: line.indexOf(selector) + 1 };
    }
  }
}
