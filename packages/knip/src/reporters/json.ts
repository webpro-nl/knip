import type { Entries } from '../types/entries.ts';
import type { InternalReporterOptions, IssueRecords, Issues, Report } from '../types/issues.ts';
import { createOwnershipEngine } from '../util/codeowners.ts';
import { isFile } from '../util/fs.ts';
import { relative, resolve } from '../util/path.ts';
import { getConfigurationHintRows } from './util/configuration-hints.ts';
import { convert, flattenIssues } from './util/util.ts';

type ExtraReporterOptions = {
  codeowners?: string;
};

export interface JSONReportNamedItem {
  name: string;
}

export interface JSONReportItem extends JSONReportNamedItem {
  namespace?: string;
  kind?: string;
  specifier?: string;
  pos?: number;
  line?: number;
  col?: number;
}

export type JSONReportEntry = {
  file: string;
  owners?: Array<JSONReportNamedItem>;
  binaries?: Array<JSONReportNamedItem>;
  catalog?: Array<JSONReportItem>;
  catalogReferences?: Array<JSONReportItem>;
  cycles?: Array<Array<JSONReportItem>>;
  dependencies?: Array<JSONReportItem>;
  devDependencies?: Array<JSONReportItem>;
  duplicates?: Array<Array<JSONReportItem>>;
  enumMembers?: Array<JSONReportItem>;
  exports?: Array<JSONReportItem>;
  files?: Array<JSONReportItem>;
  namespaceMembers?: Array<JSONReportItem>;
  nsExports?: Array<JSONReportItem>;
  nsTypes?: Array<JSONReportItem>;
  optionalPeerDependencies?: Array<JSONReportItem>;
  subpaths?: Array<JSONReportItem>;
  types?: Array<JSONReportItem>;
  unlisted?: Array<JSONReportNamedItem>;
  unresolved?: Array<JSONReportItem>;
};

export type JSONConfigurationHint = {
  type: string;
  identifier: string;
  message: string;
  filePath?: string;
};

export type JSONReport = {
  issues: Array<JSONReportEntry>;
  configurationHints?: Array<JSONConfigurationHint>;
  /** Issues held back by the suppressions file: known debt, not part of the report */
  suppressed: Array<JSONReportEntry>;
};

export default async (reporterOptions: InternalReporterOptions) => {
  const { report, issues, suppressedIssues, options, cwd, write } = reporterOptions;
  let opts: ExtraReporterOptions = {};
  try {
    opts = options ? JSON.parse(options) : opts;
  } catch (error) {
    console.error(error);
  }

  const codeownersFilePath = resolve(opts.codeowners ?? '.github/CODEOWNERS');
  const findOwners = isFile(codeownersFilePath) && createOwnershipEngine(codeownersFilePath);

  const initRow = (filePath: string) => {
    const file = relative(cwd, filePath);
    const row: JSONReportEntry = {
      file,
      ...(findOwners && { owners: findOwners(file).map(name => ({ name })) }),
      ...(report.binaries && { binaries: [] }),
      ...(report.catalog && { catalog: [] }),
      ...(report.catalogReferences && { catalogReferences: [] }),
      ...(report.cycles && { cycles: [] }),
      ...(report.dependencies && { dependencies: [] }),
      ...(report.devDependencies && { devDependencies: [] }),
      ...(report.duplicates && { duplicates: [] }),
      ...(report.enumMembers && { enumMembers: [] }),
      ...(report.exports && { exports: [] }),
      ...(report.files && { files: [] }),
      ...(report.namespaceMembers && { namespaceMembers: [] }),
      ...(report.nsExports && { nsExports: [] }),
      ...(report.nsTypes && { nsTypes: [] }),
      ...(report.optionalPeerDependencies && { optionalPeerDependencies: [] }),
      ...(report.subpaths && { subpaths: [] }),
      ...(report.types && { types: [] }),
      ...(report.unlisted && { unlisted: [] }),
      ...(report.unresolved && { unresolved: [] }),
    };
    return row;
  };

  const toEntries = (source: Issues) => {
    const json: Record<string, JSONReportEntry> = {};
    for (const [type, isReportType] of Object.entries(report) as Entries<Report>) {
      if (isReportType) {
        for (const issue of flattenIssues(source[type] as IssueRecords)) {
          const { filePath, symbol, symbols } = issue;
          json[filePath] = json[filePath] ?? initRow(filePath);
          if (type === 'duplicates' || type === 'cycles') {
            symbols && json[filePath][type]?.push(symbols.map(convert));
          } else if (type === 'binaries') {
            json[filePath][type]?.push({ name: symbol });
          } else {
            json[filePath][type]?.push(convert(issue));
          }
        }
      }
    }
    return Object.values(json);
  };

  const hintRows = getConfigurationHintRows(reporterOptions);

  const jsonReport: JSONReport = {
    issues: toEntries(issues),
    suppressed: suppressedIssues ? toEntries(suppressedIssues) : [],
    ...(hintRows.length > 0 && {
      configurationHints: hintRows.map(row => ({
        type: row.type,
        identifier: `${row.identifier}`,
        message: row.message,
        ...(row.filePath && { filePath: row.filePath }),
      })),
    }),
  };
  write(JSON.stringify(jsonReport));
};
