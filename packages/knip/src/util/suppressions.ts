import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { ISSUE_TYPES } from '../constants.ts';
import { CONTINUE, STOP } from '../graph-explorer/constants.ts';
import { walkDown } from '../graph-explorer/walk-down.ts';
import type { Counters, Issue, IssueRecords, Issues, IssueType, Rules } from '../types/issues.ts';
import type { ModuleGraph } from '../types/module-graph.ts';
import type {
  AnalysisScope,
  ApplyResult,
  SuppressionMeta,
  Suppressions,
  SuppressionsByType,
  SuppressionScope,
} from '../types/suppressions.ts';
import { LoaderError } from './errors.ts';
import { initIssues } from './issue-initializers.ts';
import { timerify } from './Performance.ts';
import { isAbsolute, join, normalize, relative, toAbsolute, toPosix } from './path.ts';
import { isObject } from './validation.ts';

const getRecords = (issues: Issues, issueType: string) => issues[issueType as IssueType] as IssueRecords;

const getSuppressionKey = (key: string, { type, symbol }: Issue, cwd: string) => {
  if (type === 'unresolved' && isAbsolute(symbol)) {
    const path = normalize(relative(cwd, toPosix(symbol)));
    if (!isAbsolute(path) && path !== '..' && !path.startsWith('../')) return `file:./${path}`;
  }
  return type === 'exports' || type === 'types' || type === 'nsExports' || type === 'nsTypes' ? symbol : key;
};

const isSuppressionsFile = (data: unknown): data is Suppressions =>
  isObject(data) && data.version === 1 && isObject(data.suppressions);

const loadSuppressions = async (filePath: string, location: string): Promise<Suppressions | undefined> => {
  if (!existsSync(filePath)) return undefined;
  const contents = await readFile(filePath, 'utf8');
  let data: unknown;
  try {
    data = JSON.parse(contents);
  } catch (cause) {
    throw new LoaderError(`Error parsing suppressions file ${location}`, { cause });
  }
  if (isSuppressionsFile(data)) return data;
  const reason =
    isObject(data) && typeof data.version === 'number' && data.version !== 1
      ? `Unsupported version ${data.version}. Expected version 1.`
      : 'Expected an object with version 1 and a suppressions object.';
  throw new LoaderError(`Invalid suppressions file ${location}. ${reason}`);
};

const saveSuppressions = async (filePath: string, suppressions: Suppressions) => {
  await writeFile(filePath, stringify(suppressions));
};

/** @internal */
export const generateSuppressions = (issues: Issues, cwd: string, rules?: Rules): Suppressions => {
  const entries: Record<string, SuppressionsByType> = {};

  for (const issueType of ISSUE_TYPES) {
    if (rules && rules[issueType] !== 'error') continue;
    const records = getRecords(issues, issueType);
    for (const [relPath, symbolMap] of Object.entries(records)) {
      const symbolNames = Object.keys(symbolMap);
      if (symbolNames.length === 0) continue;

      if (!entries[relPath]) entries[relPath] = {};
      const symbols: Record<string, SuppressionMeta> = Object.create(null);
      for (const name of symbolNames) symbols[getSuppressionKey(name, symbolMap[name], cwd)] = {};
      entries[relPath][issueType] = symbols;
    }
  }

  return { version: 1, suppressions: entries };
};

/** @internal */
export const applySuppressions = (issues: Issues, bulk: Suppressions, cwd: string, rules?: Rules): ApplyResult => {
  const suppressedIssues = initIssues();
  let suppressedCount = 0;

  for (const [key, byType] of Object.entries(bulk.suppressions)) {
    for (const issueType of ISSUE_TYPES) {
      const entry = byType[issueType];
      if (!entry) continue;
      if (rules && rules[issueType] !== 'error') continue;

      const records = getRecords(issues, issueType);
      const current = records[key];
      if (!current) continue;
      let matchedAny = false;
      for (const name in current) {
        const issue = current[name];
        const symbol = getSuppressionKey(name, issue, cwd);
        if (Object.hasOwn(entry, symbol)) {
          const suppressed = getRecords(suppressedIssues, issueType);
          suppressed[key] ??= Object.create(null);
          suppressed[key][symbol] = issue;
          delete current[name];
          suppressedCount++;
          matchedAny = true;
        }
      }

      if (matchedAny && Object.keys(current).length === 0) delete records[key];
    }
  }

  return { suppressedCount, suppressedIssues };
};

/** @internal */
export const pruneSuppressions = (
  bulk: Suppressions,
  isInScope: SuppressionScope,
  getCurrent: (file: string, issueType: IssueType) => Record<string, unknown> | undefined
): Suppressions => {
  const pruned: Record<string, SuppressionsByType> = {};

  for (const [key, byType] of Object.entries(bulk.suppressions)) {
    const prunedByType: SuppressionsByType = {};

    for (const issueType of ISSUE_TYPES) {
      const entry = byType[issueType];
      if (!entry) continue;

      if (!isInScope(key, issueType)) {
        prunedByType[issueType] = entry;
        continue;
      }

      const current = getCurrent(key, issueType);
      if (!current) continue;
      const remaining: Record<string, SuppressionMeta> = Object.create(null);
      for (const [s, meta] of Object.entries(entry)) {
        if (Object.hasOwn(current, s)) remaining[s] = meta;
      }
      if (Object.keys(remaining).length > 0) {
        prunedByType[issueType] = remaining;
      }
    }

    if (Object.keys(prunedByType).length > 0) pruned[key] = prunedByType;
  }

  return { version: 1, suppressions: pruned };
};

/** @internal */
export const mergeSuppressions = (existing: Suppressions, incoming: Suppressions): Suppressions => {
  const merged: Record<string, SuppressionsByType> = {};

  const allKeys = new Set([...Object.keys(existing.suppressions), ...Object.keys(incoming.suppressions)]);

  for (const key of allKeys) {
    const existingByType: SuppressionsByType = existing.suppressions[key] ?? {};
    const incomingByType: SuppressionsByType = incoming.suppressions[key] ?? {};
    const mergedByType: SuppressionsByType = {};

    for (const issueType of ISSUE_TYPES) {
      const existingEntry = existingByType[issueType];
      const incomingEntry = incomingByType[issueType];

      if (!incomingEntry) {
        if (existingEntry) mergedByType[issueType] = existingEntry;
        continue;
      }

      if (!existingEntry) {
        mergedByType[issueType] = incomingEntry;
        continue;
      }

      const symbols: Record<string, SuppressionMeta> = Object.create(null);
      for (const [s, meta] of Object.entries(existingEntry)) symbols[s] = meta;
      for (const [s, meta] of Object.entries(incomingEntry)) {
        if (!symbols[s]) symbols[s] = meta;
      }
      mergedByType[issueType] = symbols;
    }

    if (Object.keys(mergedByType).length > 0) merged[key] = mergedByType;
  }

  return { version: 1, suppressions: merged };
};

interface SuppressionsOptions {
  cwd: string;
  isSuppressAll: boolean;
  isPruneSuppressions: boolean;
  suppressionsLocation: string;
  noSuppressions: boolean;
  checkSuppressions: boolean;
  rules: Rules;
}

export interface SuppressionsState {
  suppressions: Suppressions;
  suppressedIssues: Issues;
  suppressedCount: number;
}

export const cloneIssues = (issues: Issues) => {
  const clone = initIssues();
  for (const issueType of ISSUE_TYPES) {
    for (const [filePath, records] of Object.entries(getRecords(issues, issueType))) {
      getRecords(clone, issueType)[filePath] = { ...records };
    }
  }
  return clone;
};

export const applySuppressionsToResults = (
  issues: Issues,
  counters: Counters,
  suppressions: Suppressions,
  options: Pick<SuppressionsOptions, 'cwd' | 'rules'>
): SuppressionsState => {
  const { suppressedCount, suppressedIssues } = applySuppressions(issues, suppressions, options.cwd, options.rules);

  for (const issueType of ISSUE_TYPES) {
    const records = getRecords(issues, issueType);
    let count = 0;
    for (const rec of Object.values(records)) count += Object.keys(rec).length;
    counters[issueType] = count;
  }

  return { suppressions, suppressedIssues, suppressedCount };
};

export const keepSuppressedReExports = (
  issues: Issues,
  suppressedIssues: Issues,
  graph: ModuleGraph,
  entryPaths: Set<string>
) => {
  const types = ['exports', 'types', 'nsExports', 'nsTypes'] as const;
  const suppressed = new Set<string>();
  for (const type of types) {
    for (const records of Object.values(suppressedIssues[type])) {
      for (const issue of Object.values(records)) suppressed.add(`${issue.filePath}:${issue.symbol}`);
    }
  }
  if (suppressed.size === 0) return;

  const stopAtSuppressed = (_filePath: string, _identifier: string, importingFile: string, identifier: string) =>
    suppressed.has(`${importingFile}:${identifier}`) ? STOP : CONTINUE;
  for (const type of types) {
    for (const records of Object.values(issues[type])) {
      for (const issue of Object.values(records)) {
        if (walkDown(graph, issue.filePath, issue.symbol, stopAtSuppressed, entryPaths)) issue.isFixable = false;
      }
    }
  }
};

const countEntries = (suppressions: Suppressions) => {
  let count = 0;
  for (const byType of Object.values(suppressions.suppressions)) {
    for (const entry of Object.values(byType)) count += Object.keys(entry).length;
  }
  return count;
};

const getSuppressionsFilePath = (options: SuppressionsOptions) => toAbsolute(options.suppressionsLocation, options.cwd);

const createScope =
  (options: SuppressionsOptions, scope: AnalysisScope): SuppressionScope =>
  (key, issueType) => {
    if (options.rules[issueType] !== 'error') return false;
    const entryPath = join(options.cwd, key);
    if (!scope.workspaceFilePathFilter(entryPath)) return false;
    return scope.isConsidered(entryPath) || !existsSync(entryPath);
  };

/**
 * Moves suppressed issues out of the report and into a sidecar. Pure: reads the suppressions file,
 * never writes it, so editors and agents can share it with the CLI.
 */
const readAndApplySuppressions = async (
  issues: Issues,
  counters: Counters,
  options: SuppressionsOptions
): Promise<SuppressionsState | undefined> => {
  if (options.isSuppressAll || options.noSuppressions) return undefined;

  const suppressions = await loadSuppressions(getSuppressionsFilePath(options), options.suppressionsLocation);
  if (!suppressions) return undefined;

  return applySuppressionsToResults(issues, counters, suppressions, options);
};

export const _readAndApplySuppressions = timerify(readAndApplySuppressions);

/**
 * Updates the suppressions file, but only when asked to. CLI only — never call this from a session,
 * and never let a plain run write: this file is committed, and a read should not change it.
 */
export const writeSuppressions = async (
  issues: Issues,
  options: SuppressionsOptions,
  scope: AnalysisScope,
  state: SuppressionsState | undefined
): Promise<{ message: string } | { staleCount: number }> => {
  const filePath = getSuppressionsFilePath(options);
  const location = options.suppressionsLocation;
  const isInScope = createScope(options, scope);

  if (options.isSuppressAll) {
    const newSuppressions = generateSuppressions(issues, options.cwd, options.rules);
    const existing = await loadSuppressions(filePath, location);
    const merged = existing
      ? mergeSuppressions(
          pruneSuppressions(existing, isInScope, (key, type) => newSuppressions.suppressions[key]?.[type]),
          newSuppressions
        )
      : newSuppressions;
    await saveSuppressions(filePath, merged);
    return { message: `Suppressions written to ${location}` };
  }

  if (!state) return { staleCount: 0 };

  const updated = pruneSuppressions(state.suppressions, isInScope, (key, type) => state.suppressedIssues[type][key]);
  const staleCount = countEntries(state.suppressions) - countEntries(updated);

  if (options.isPruneSuppressions) {
    if (
      staleCount > 0 ||
      Object.keys(state.suppressions.suppressions).length !== Object.keys(updated.suppressions).length
    ) {
      await saveSuppressions(filePath, updated);
    }
    return { message: `Pruned ${staleCount} ${staleCount === 1 ? 'suppression' : 'suppressions'} from ${location}` };
  }

  return { staleCount };
};

/** @internal */
export const stringify = (data: Suppressions) => {
  const files = Object.keys(data.suppressions).sort();
  let out = '{\n  "version": 1,\n  "suppressions": {';
  for (let i = 0; i < files.length; i++) {
    if (i) out += ',';
    const byType = data.suppressions[files[i]];
    out += `\n    ${JSON.stringify(files[i])}: {`;
    let tj = 0;
    for (const t of Object.keys(byType).sort() as IssueType[]) {
      const entry = byType[t];
      if (!entry) continue;
      if (tj++) out += ',';
      out += `\n      ${JSON.stringify(t)}: {`;
      const symbols = Object.keys(entry).sort();
      for (let k = 0; k < symbols.length; k++) {
        if (k) out += ',';
        out += `\n        ${JSON.stringify(symbols[k])}: ${JSON.stringify(entry[symbols[k]])}`;
      }
      out += '\n      }';
    }
    out += '\n    }';
  }
  out += '\n  }\n}\n';
  return out;
};
