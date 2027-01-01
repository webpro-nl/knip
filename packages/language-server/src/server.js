import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createOptions, createSession, KNIP_CONFIG_LOCATIONS } from 'knip/session';
import { FileChangeType, ProposedFeatures, TextDocuments } from 'vscode-languageserver';
import { CodeActionKind, createConnection } from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import pkg from '../package.json' with { type: 'json' };
import {
  createAddJSDocTagEdit,
  createDeleteFileEdit,
  createRemoveDependencyEdit,
  createRemoveExportEdit,
} from './code-actions.js';
import {
  DEFAULT_JSDOC_TAGS,
  NOTIFICATION_MODULE_GRAPH_BUILT,
  REQUEST_FILE_NODE,
  REQUEST_PACKAGE_JSON,
  REQUEST_RESTART,
  REQUEST_RESULTS,
  REQUEST_START,
  REQUEST_STOP,
  SESSION_LOADING,
} from './constants.js';
import { issueToDiagnostic } from './diagnostics.js';

const RESTART_FOR = new Set(['package.json', ...KNIP_CONFIG_LOCATIONS]);

/** @param {string} resolvedPath */
function readKnipVersion(resolvedPath) {
  for (let dir = path.dirname(resolvedPath); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    try {
      const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
      if (pkg.name === 'knip') return ` v${pkg.version}`;
    } catch {}
  }
  return '';
}

/** @type {Config} */
const DEFAULT_CONFIG = {
  deferSession: false,
  editor: {
    severity: 'default',
    exports: {
      codelens: { enabled: true },
      hover: { enabled: true, includeImportLocationSnippet: false, maxSnippets: 10, timeout: 300 },
      quickfix: { enabled: true },
      highlight: {
        dimExports: false,
        dimTypes: false,
        dimEnumMembers: false,
        dimDuplicates: false,
      },
    },
  },
  imports: { enabled: true },
  exports: { enabled: true, contention: { enabled: true } },
  suppressions: { enabled: true },
};

/** @param {string} value */
const toPosix = value => value.split(path.sep).join(path.posix.sep);

/**
 * @param {string} filePath
 * @param {string} from
 * @param {string} to
 */
const rebase = (filePath, from, to) => {
  if (path.relative(from, to) === '') return filePath;
  const relPath = path.relative(from, filePath);
  if (relPath === '..' || relPath.startsWith(`..${path.sep}`) || path.isAbsolute(relPath)) return filePath;
  return path.join(to, relPath);
};

/**
 * @import { Issues, Rules } from 'knip/session';
 * @import { Connection, Diagnostic, CodeAction } from 'vscode-languageserver';
 * @import { CodeActionParams, DidChangeWatchedFilesParams } from 'vscode-languageserver';
 * @import { Config, IssuesByUri } from './types.js';
 *
 * @typedef {import('knip/session').Session} Session
 * @typedef {import('knip/session').File} File
 */

const FILE_CHANGE_TYPES = new Map([
  [FileChangeType.Created, 'added'],
  [FileChangeType.Deleted, 'deleted'],
  [FileChangeType.Changed, 'modified'],
]);

const ISSUE_DESC = {
  enumMembers: 'enum member',
  namespaceMembers: 'namespace member',
  types: 'export keyword',
  exports: 'export keyword',
};

export class LanguageServer {
  /** @type {Connection} */
  connection;

  /** @type {undefined | string} */
  cwd;

  /** @type {undefined | string} */
  root;

  /** @type Set<string> */
  published = new Set();

  /** @type {undefined | Session} */
  session;

  revision = 0;

  /** @type {undefined | number} */
  failedRevision;

  /** @type {Rules}  */
  rules = {};

  /** @type {IssuesByUri} */
  issuesByUri = new Map();

  /** @type {Map<string, import('vscode-languageserver').Diagnostic[]>} */
  cycleDiagnostics = new Map();

  /** @type TextDocuments<TextDocument> */
  documents;

  /** @type {Config | undefined} */
  initConfig;

  constructor() {
    this.connection = createConnection(ProposedFeatures.all);
    this.documents = new TextDocuments(TextDocument);
    console.log = this.connection.console.log.bind(this.connection.console);
    console.warn = this.connection.console.warn.bind(this.connection.console);
    console.error = this.connection.console.error.bind(this.connection.console);
    console.info = this.connection.console.info.bind(this.connection.console);
    this.setupHandlers();
    this.documents.listen(this.connection);
    this.connection.listen();
  }

  setupHandlers() {
    this.connection.onInitialize(params => {
      const uri = params.workspaceFolders?.[0]?.uri;

      if (!uri) return { capabilities: {} };

      this.cwd = params.initializationOptions?.cwd ?? fileURLToPath(uri);

      this.initConfig = params.initializationOptions?.config;

      const capabilities = {
        codeActionProvider: {
          codeActionKinds: [CodeActionKind.QuickFix],
        },
      };

      return {
        capabilities,
        serverInfo: {
          name: pkg.name,
          version: pkg.version,
        },
      };
    });

    this.connection.onInitialized(async () => {
      const revision = this.revision;
      const config = await this.getConfig();
      if (revision === this.revision && config?.deferSession !== true) this.start();
    });

    this.connection.onRequest(REQUEST_START, () => this.start());

    this.connection.onRequest(REQUEST_STOP, () => this.stop());

    this.connection.onShutdown(() => this.stop());

    this.connection.onRequest(REQUEST_RESTART, () => this.restart());

    this.connection.onRequest(REQUEST_RESULTS, () => this.getResults());

    this.connection.onRequest(REQUEST_FILE_NODE, async params => {
      const config = await this.getConfig();
      const isShowContention = config.exports?.contention?.enabled !== false;
      return this.getFileDescriptor(fileURLToPath(params.uri), { isShowContention });
    });

    this.connection.onRequest(REQUEST_PACKAGE_JSON, () => this.getPackageJsonDescriptor());

    this.connection.onCodeAction(params => this.handleCodeAction(params));

    this.connection.onDidChangeWatchedFiles(params => this.handleFileChanges(params));
  }

  /** @returns {Promise<Config>} */
  async getConfig() {
    try {
      const config = await this.connection.workspace.getConfiguration('knip');
      if (config?.editor) return config;
    } catch {}
    return this.initConfig ?? DEFAULT_CONFIG;
  }

  /**
   * @param {Issues} issues
   * @param {Config} config
   * @param {Rules} rules
   * */
  buildDiagnostics(issues, config, rules) {
    /** @type {Map<string, Diagnostic[]>} */
    const diagnostics = new Map();
    this.issuesByUri.clear();
    const cwd = this.cwd ?? process.cwd();
    const root = this.root ?? cwd;

    for (const issuesForType of Object.values(issues)) {
      for (const issuesForFile of Object.values(issuesForType)) {
        for (const issue of Object.values(issuesForFile)) {
          const filePath = rebase(issue.filePath, root, cwd);
          const uri = pathToFileURL(filePath).toString();
          if (!diagnostics.has(uri)) diagnostics.set(uri, []);
          const document = this.documents.get(uri);
          const diagnostic = issueToDiagnostic(issue, rules, config, document);
          diagnostics.get(uri)?.push(diagnostic);
          if (!this.issuesByUri.has(uri)) this.issuesByUri.set(uri, new Map());
          const key = `${diagnostic.range.start.line}:${diagnostic.range.start.character}`;
          this.issuesByUri.get(uri)?.set(key, { issue, issueType: issue.type, diagnostic });
        }
      }
    }
    return diagnostics;
  }

  /** @param {Map<string, Diagnostic[]>} newDiags */
  publishDiagnostics(newDiags) {
    for (const [uri, diagnostics] of this.cycleDiagnostics) {
      const existing = newDiags.get(uri) || [];
      newDiags.set(uri, [...existing, ...diagnostics]);
    }
    for (const [uri, diagnostics] of newDiags) this.connection.sendDiagnostics({ uri, diagnostics });
    for (const uri of this.published) if (!newDiags.has(uri)) this.connection.sendDiagnostics({ uri, diagnostics: [] });
    this.published = new Set(newDiags.keys());
  }

  async #resolveKnipSession() {
    if (this.cwd) {
      try {
        const localRequire = createRequire(path.join(this.cwd, 'package.json'));
        const resolved = localRequire.resolve('knip/session');
        const local = await import(pathToFileURL(resolved).href);
        this.connection.console.log(`Using local knip${readKnipVersion(resolved)}`);
        return local;
      } catch {}
    }
    this.connection.console.log(
      `Using bundled knip${readKnipVersion(createRequire(import.meta.url).resolve('knip/session'))}`
    );
    return { createOptions, createSession };
  }

  async start() {
    if (this.session) return;
    const revision = ++this.revision;

    try {
      const config = await this.getConfig();
      if (revision !== this.revision) return;
      const knip = await this.#resolveKnipSession();
      if (revision !== this.revision) return;

      const configFilePath = config?.configFilePath
        ? path.isAbsolute(config.configFilePath)
          ? config.configFilePath
          : path.resolve(this.cwd ?? process.cwd(), config.configFilePath)
        : undefined;

      this.connection.console.log('Creating options');
      const options = await knip.createOptions({
        cwd: this.cwd,
        isSession: true,
        args: { config: configFilePath, 'no-suppressions': config.suppressions?.enabled === false },
      });
      if (revision !== this.revision) return;
      this.rules = options.rules;
      this.root = options.cwd;

      this.connection.console.log('Building module graph...');
      const start = Date.now();
      const session = await knip.createSession(options);
      if (revision !== this.revision) return;
      this.connection.console.log(`Finished building module graph (${Date.now() - start}ms)`);

      this.session = session;
      this.publishDiagnostics(this.buildDiagnostics(session.getIssues().issues, config, this.rules));
      this.connection.sendNotification(NOTIFICATION_MODULE_GRAPH_BUILT, { duration: Date.now() - start });
    } catch (_error) {
      if (revision !== this.revision) return;
      this.failedRevision = revision;
      this.connection.console.error(`Error: ${_error}`);
    }
  }

  stop() {
    this.revision++;
    this.session = undefined;
    this.fileCache = undefined;
    this.packageJsonCache = undefined;
    this.cycleDiagnostics.clear();
    this.issuesByUri.clear();
    for (const uri of this.published) this.connection.sendDiagnostics({ uri, diagnostics: [] });
    this.published.clear();
  }

  async restart() {
    this.stop();
    await this.start();
  }

  getResults() {
    if (!this.session) return null;
    return this.toClient(this.session.getResults());
  }

  /**
   * @template T
   * @param {T} value
   * @returns {T}
   */
  toClient(value) {
    const cwd = this.cwd ?? process.cwd();
    const root = this.root ?? cwd;
    if (value === undefined || path.relative(root, cwd) === '') return value;
    return JSON.parse(JSON.stringify(value), (_key, item) =>
      typeof item === 'string' && path.isAbsolute(item) ? rebase(item, root, cwd) : item
    );
  }

  /**
   * @param {DidChangeWatchedFilesParams} params
   * @return {Promise<void>}
   */
  async handleFileChanges(params) {
    this.fileCache = undefined;
    this.packageJsonCache = undefined;
    const session = this.session;
    if (!session && this.failedRevision !== this.revision) return;

    const cwd = this.cwd ?? process.cwd();

    /** @type {{ type: "added" | "deleted" | "modified"; filePath: string }[]} */
    const changes = [];
    for (const change of params.changes) {
      if (!change.uri.startsWith('file:')) continue;
      const filePath = fileURLToPath(change.uri);
      if (!filePath.startsWith(cwd) || filePath.includes('/.git/')) continue;
      if (RESTART_FOR.has(path.basename(change.uri))) return this.restart();
      const type = FILE_CHANGE_TYPES.get(change.type);
      if (!type) continue;
      changes.push({ type, filePath: rebase(filePath, cwd, this.root ?? cwd) });
    }

    if (!session || changes.length === 0) return;

    try {
      const result = await session.handleFileChanges(changes);

      if (!result || this.session !== session) return;
      this.fileCache = undefined;
      this.packageJsonCache = undefined;
      this.cycleDiagnostics.clear();

      this.connection.console.log(
        `Module graph updated (${Math.floor(result.duration)}ms • ${(result.mem / 1024 / 1024).toFixed(2)}M)`
      );

      const config = await this.getConfig();
      if (this.session !== session) return;
      this.publishDiagnostics(this.buildDiagnostics(session.getIssues().issues, config, this.rules));
      this.connection.sendNotification(NOTIFICATION_MODULE_GRAPH_BUILT, { duration: result.duration });
    } catch (_error) {
      if (this.session !== session) return;
      this.connection.console.error(`Error handling file changes: ${_error}`);
    }
  }

  /**
   * @param {string} filePath
   * @param {{ isShowContention?: boolean }} [options]
   * @returns {File | typeof SESSION_LOADING | undefined}
   */
  getFileDescriptor(filePath, options) {
    if (!this.session) return SESSION_LOADING;
    const relPath = toPosix(path.relative(this.cwd ?? process.cwd(), filePath));
    if (relPath.startsWith('..')) return;
    if (this.fileCache?.filePath === relPath) return this.fileCache.file;
    const startTime = performance.now();
    const file = this.toClient(this.session.describeFile(relPath, options));
    if (file) {
      const duration = Math.round(performance.now() - startTime);
      const mem = process.memoryUsage().heapUsed;
      this.connection.console.log(
        `Received file descriptor (${relPath} • ${duration}ms • ${(mem / 1024 / 1024).toFixed(2)}M)`
      );
      const m = file.metrics;
      this.connection.console.log(
        `  ↳ imports: ${Math.round(m.imports)}ms, exports: ${Math.round(m.exports)}ms, cycles: ${Math.round(m.cycles)}ms, contention: ${Math.round(m.contention)}ms`
      );
    } else {
      this.connection.console.log(`File not in project (${relPath})`);
    }
    this.fileCache = { filePath: relPath, file };
    return file;
  }

  /**
   * @returns {import('knip/session').PackageJsonFile & { dependenciesUsage: Record<string, import('knip/session').DependencyNodes> } | typeof SESSION_LOADING}
   */
  getPackageJsonDescriptor() {
    if (!this.session) return SESSION_LOADING;
    if (this.packageJsonCache) return this.packageJsonCache;
    const result = this.session.describePackageJson();
    // Convert Map to object for JSON serialization
    this.packageJsonCache = this.toClient({ dependenciesUsage: Object.fromEntries(result.dependenciesUsage) });
    return this.packageJsonCache;
  }

  /**
   * @param {CodeActionParams} params
   * @returns {Promise<CodeAction[]>}
   */
  async handleCodeAction(params) {
    const config = await this.getConfig();
    if (!config.editor.exports.quickfix.enabled) return [];

    const uri = params.textDocument.uri;
    const issuesForUri = this.issuesByUri.get(uri);
    if (!issuesForUri) return [];
    const document = this.documents.get(uri);
    const jsdocTags = Array.isArray(config.editor.exports.quickfix.jsdocTags)
      ? config.editor.exports.quickfix.jsdocTags
      : DEFAULT_JSDOC_TAGS;

    /** @type {CodeAction[]} */
    const codeActions = [];

    for (const diagnostic of params.context.diagnostics) {
      if (diagnostic.source !== 'knip') continue;

      const key = `${diagnostic.range.start.line}:${diagnostic.range.start.character}`;
      const issuesForFile = issuesForUri.get(key);
      if (!issuesForFile) continue;

      const { issue, issueType } = issuesForFile;

      if (
        issueType === 'exports' ||
        issueType === 'types' ||
        issueType === 'enumMembers' ||
        issueType === 'namespaceMembers'
      ) {
        const removeExportEdit = createRemoveExportEdit(document, uri, issue);
        if (removeExportEdit) {
          codeActions.push({
            title: `Remove ${ISSUE_DESC[issueType]} (${issue.symbol})`,
            kind: CodeActionKind.QuickFix,
            diagnostics: [diagnostic],
            edit: removeExportEdit,
          });
        } else if (issueType !== 'enumMembers') continue;

        if (document) {
          for (const tag of jsdocTags) {
            const jsdocEdit = createAddJSDocTagEdit(document, issue, tag);
            if (!jsdocEdit) continue;
            codeActions.push({
              title: `Add ${tag} JSDoc tag`,
              kind: CodeActionKind.QuickFix,
              diagnostics: [diagnostic],
              edit: { changes: { [uri]: jsdocEdit } },
            });
          }
        }
      }

      if (issueType === 'dependencies' || issueType === 'devDependencies') {
        const removeDependencyEdit = createRemoveDependencyEdit(document, uri, issue);
        if (!removeDependencyEdit) continue;
        codeActions.push({
          title: `Remove dependency "${issue.symbol}"`,
          kind: CodeActionKind.QuickFix,
          diagnostics: [diagnostic],
          edit: removeDependencyEdit,
        });
      }

      if (issueType === 'unlisted') {
        const workspacePath = path.resolve(this.cwd ?? process.cwd(), issue.workspace);
        codeActions.push({
          title: `Install '${issue.symbol}' as dependency`,
          kind: CodeActionKind.QuickFix,
          diagnostics: [diagnostic],
          command: {
            title: `Install '${issue.symbol}' as dependency`,
            command: 'knip.installDependency',
            arguments: [issue.symbol, 'dependencies', workspacePath],
          },
        });

        codeActions.push({
          title: `Install '${issue.symbol}' as devDependency`,
          kind: CodeActionKind.QuickFix,
          diagnostics: [diagnostic],
          command: {
            title: `Install '${issue.symbol}' as devDependency`,
            command: 'knip.installDependency',
            arguments: [issue.symbol, 'devDependencies', workspacePath],
          },
        });
      }

      if (issueType === 'files') {
        const deleteEdit = createDeleteFileEdit(uri);
        if (deleteEdit) {
          codeActions.push({
            title: `Delete this file`,
            kind: CodeActionKind.QuickFix,
            diagnostics: [diagnostic],
            edit: deleteEdit,
          });
        }
      }
    }

    return codeActions;
  }
}
