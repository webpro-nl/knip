import { createHash } from 'node:crypto';
import type * as codeclimate from 'codeclimate-types';
import type { Entries } from '../types/entries.ts';
import type { InternalReporterOptions, IssueSeverity, IssueSymbol, IssueType, Report } from '../types/issues.ts';
import { toRelative } from '../util/path.ts';
import { getHintsWithMessage } from './util/configuration-hints.ts';
import { flattenIssues, getIssueDescription, getIssuePrefix, getIssueTypeTitle } from './util/util.ts';

export default async (options: InternalReporterOptions) => {
  const { report, issues, cwd, isTreatConfigHintsAsErrors, write } = options;
  const entries: codeclimate.Issue[] = [];

  for (const [type, isReportType] of Object.entries(report) as Entries<Report>) {
    if (!isReportType) {
      continue;
    }

    for (const issue of flattenIssues(issues[type])) {
      const { filePath } = issue;

      if (type === 'duplicates' && issue.symbols) {
        entries.push(
          ...issue.symbols.map<codeclimate.Issue>(symbol => ({
            type: 'issue',
            check_name: getIssueTypeTitle(type),
            description: getSymbolDescription({ type: issue.type, symbol, parentSymbol: issue.parentSymbol }),
            categories: ['Duplication'],
            location: createLocation(filePath, cwd, symbol.line, symbol.col),
            severity: convertSeverity(issue.severity),
            fingerprint: createFingerprint(filePath, cwd, symbol.symbol),
          }))
        );
      } else {
        entries.push({
          type: 'issue',
          check_name: getIssueTypeTitle(type),
          description: getIssueDescription(issue),
          categories: ['Bug Risk'],
          location: createLocation(filePath, cwd, issue.line, issue.col),
          severity: convertSeverity(issue.severity),
          fingerprint: createFingerprint(filePath, cwd, issue.symbol),
        });
      }
    }
  }

  for (const { filePath, name, message } of getHintsWithMessage(options)) {
    const description = `${message}: ${name}`;
    entries.push({
      type: 'issue',
      check_name: 'Configuration hints',
      description,
      categories: ['Bug Risk'],
      location: createLocation(filePath, cwd),
      severity: convertSeverity(isTreatConfigHintsAsErrors ? 'error' : undefined),
      fingerprint: createFingerprint(filePath, cwd, description),
    });
  }

  write(JSON.stringify(entries));
};

function convertSeverity(severity?: IssueSeverity): codeclimate.Severity {
  switch (severity) {
    case 'error':
      return 'major';
    case 'warn':
      return 'minor';
    default:
      return 'info';
  }
}

function getSymbolDescription({
  type,
  symbol,
  parentSymbol,
}: {
  type: IssueType;
  symbol: IssueSymbol;
  parentSymbol?: string;
}) {
  return `${getIssuePrefix(type)}: ${symbol.symbol}${parentSymbol ? ` (${parentSymbol})` : ''}`;
}

function createLocation(filePath: string, cwd: string, line?: number, col?: number): codeclimate.Location {
  if (col !== undefined) {
    return {
      path: toRelative(filePath, cwd),
      positions: {
        begin: {
          line: line ?? 0,
          column: col,
        },
        end: {
          line: line ?? 0,
          column: col,
        },
      },
    };
  }

  return {
    path: toRelative(filePath, cwd),
    lines: {
      begin: line ?? 0,
      end: line ?? 0,
    },
  };
}

function createFingerprint(filePath: string, cwd: string, message: string): string {
  const md5 = createHash('md5');

  md5.update(toRelative(filePath, cwd));
  md5.update(message);

  return md5.digest('hex');
}
