import type { CatalogCounselor } from '../CatalogCounselor.ts';
import type { ConfigurationChief, Workspace } from '../ConfigurationChief.ts';
import { getUnusedIgnorePatternHints, settleConfigurationHints } from '../configuration-hints.ts';
import type { ConsoleStreamer } from '../ConsoleStreamer.ts';
import type { DependencyDeputy } from '../DependencyDeputy.ts';
import { Plugins } from '../plugins.ts';
import { createGraphExplorer } from '../graph-explorer/explorer.ts';
import {
  getIgnoredCycleImportFlags,
  getIssueType,
  getRuntimeImport,
  hasStrictlyEnumReferences,
} from '../graph-explorer/utils.ts';
import type { IssueCollector } from '../IssueCollector.ts';
import type { ProjectPrincipal } from '../ProjectPrincipal.ts';
import traceReporter from '../reporters/trace.ts';
import type { CyclesConfig, IgnoreExportsUsedInFile, IgnorePatterns } from '../types/config.ts';
import type { PluginName } from '../types/PluginNames.ts';
import type { Export, ExportMember, ImportMaps, ModuleGraph } from '../types/module-graph.ts';
import { shouldCountRefs } from '../typescript/ast-nodes.ts';
import type { ClassMemberCandidate } from '../typescript/class-members.ts';
import type { MainOptions } from '../util/create-options.ts';
import { getPackageNameFromModuleSpecifier } from '../util/modules.ts';
import { declarationExtensionMap } from '../util/package-json.ts';
import { extname, isInNodeModules, join, relative } from '../util/path.ts';
import { perfObserver, timerify } from '../util/Performance.ts';
import { findMatch } from '../util/regex.ts';
import { getShouldIgnoreHandler, getShouldIgnoreTagHandler, hasTag, isAlwaysIgnored } from '../util/tag.ts';
import { DEFAULT_EXTENSIONS, IMPORT_FLAGS, INTERNAL_TAG } from '../constants.ts';
import type { SubpathReferences } from './SubpathReferences.ts';

interface AnalyzeOptions {
  analyzedFiles: Set<string>;
  counselor: CatalogCounselor;
  chief: ConfigurationChief;
  collector: IssueCollector;
  deputy: DependencyDeputy;
  enabledPluginsStore: Map<string, PluginName[]>;
  entryPaths: Set<string>;
  graph: ModuleGraph;
  principal: ProjectPrincipal;
  streamer: ConsoleStreamer;
  subpathReferences: SubpathReferences;
  unreferencedFiles: Set<string>;
  options: MainOptions;
}

const toCyclePathKey = (path: string[]) => {
  const length = path.length > 1 && path[0] === path[path.length - 1] ? path.length - 1 : path.length;
  let start = 0;
  for (let i = 1; i < length; i++) if (path[i] < path[start]) start = i;
  return [...path.slice(start, length), ...path.slice(0, start)].join('\0');
};

const getAllowedCyclePaths = (cycles: CyclesConfig) => {
  const paths = new Map<string, string[][]>();
  if (!cycles.allow) return paths;
  for (const path of cycles.allow) {
    if (path.length === 0) continue;
    const key = toCyclePathKey(path);
    const entries = paths.get(key);
    if (entries) entries.push(path);
    else paths.set(key, [path]);
  }
  return paths;
};

export const analyze = async ({
  analyzedFiles,
  counselor,
  chief,
  collector,
  deputy,
  enabledPluginsStore,
  entryPaths,
  graph,
  principal,
  streamer,
  subpathReferences,
  unreferencedFiles,
  options,
}: AnalyzeOptions) => {
  const shouldIgnore = getShouldIgnoreHandler(options.isProduction);
  const shouldIgnoreTags = getShouldIgnoreTagHandler(options.tags);

  const explorer = createGraphExplorer(graph, entryPaths, options.isSession);

  const isReferencedInUsedExport = (
    exportedItem: Export,
    filePath: string,
    includeEntryExports: boolean,
    ignoreExportsUsedInFile: IgnoreExportsUsedInFile,
    visited?: Set<string>
  ) => {
    if (!exportedItem.referencedIn) return false;
    const file = graph.get(filePath);
    if (!file) return false;
    for (const containingExport of exportedItem.referencedIn) {
      const inExport = file.exports.get(containingExport);
      if (!inExport) continue;
      if (
        (inExport.type === 'type' || inExport.type === 'interface' || inExport.type === 'enum') &&
        !shouldCountRefs(ignoreExportsUsedInFile, inExport.type)
      ) {
        continue;
      }
      if (inExport.hasRefsInFile || inExport.isRegistered) return true;
      if (explorer.isReferenced(filePath, containingExport, { traverseEntries: includeEntryExports })[0]) return true;
      if (inExport.referencedIn) {
        const v = visited ?? new Set();
        if (!v.has(containingExport)) {
          v.add(containingExport);
          if (isReferencedInUsedExport(inExport, filePath, includeEntryExports, ignoreExportsUsedInFile, v))
            return true;
        }
      }
    }
    return false;
  };

  const getMemberIssues = (
    exportedItem: Export,
    filePath: string,
    identifier: string,
    workspace: Workspace,
    importsForExport: ImportMaps
  ) => {
    const isEnumMembers = options.includedIssueTypes.enumMembers && exportedItem.type === 'enum';
    const isNsMembers =
      options.includedIssueTypes.namespaceMembers && exportedItem.members.length > 0 && exportedItem.type !== 'enum';

    if (!isEnumMembers && !isNsMembers) return;
    if (exportedItem.members.length === 0) return;
    if (explorer.isEnumerated(filePath, identifier)) return;
    if (!options.includedIssueTypes.nsTypes && importsForExport.refs?.has(identifier)) return;
    if (isEnumMembers && hasStrictlyEnumReferences(importsForExport, identifier)) return;

    const issueType: 'enumMembers' | 'namespaceMembers' = isEnumMembers ? 'enumMembers' : 'namespaceMembers';
    const unusedMembers: ExportMember[] = [];
    const ignoredMembers: ExportMember[] = [];

    for (const member of exportedItem.members) {
      if (findMatch(workspace.ignoreMembers, member.identifier)) continue;
      if (shouldIgnore(member.jsDocTags)) continue;
      if (member.hasRefsInFile) continue;

      const [isMemberReferenced] = explorer.isReferenced(filePath, `${identifier}.${member.identifier}`, {
        traverseEntries: true,
        treatStarAtEntryAsReferenced: true,
      });
      const isMemberIgnored = shouldIgnoreTags(member.jsDocTags);

      if (!isMemberReferenced) {
        if (!isMemberIgnored) unusedMembers.push(member);
      } else if (isMemberIgnored) {
        ignoredMembers.push(member);
      }
    }

    return { issueType, unusedMembers, ignoredMembers };
  };

  const memberNames: IgnorePatterns = [];
  if (options.includedIssueTypes.classMembers) {
    for (const name of new Set([...enabledPluginsStore.values()].flat())) {
      for (const pattern of Plugins[name].classMembers ?? []) memberNames.push(pattern);
    }
  }

  const seenClassMembers = new Set<string>();

  const addClassMembers = (
    exportedItem: Export,
    filePath: string,
    identifier: string,
    workspace: Workspace,
    candidates: ClassMemberCandidate[]
  ) => {
    if (!exportedItem.classMembers?.length) return;
    for (const member of exportedItem.classMembers) {
      // The same class can be exported more than once
      const id = `${filePath}:${member.pos}`;
      if (seenClassMembers.has(id)) continue;
      seenClassMembers.add(id);
      if (findMatch(workspace.ignoreMembers, member.identifier)) continue;
      if (findMatch(memberNames, member.identifier)) continue;
      if (shouldIgnore(member.jsDocTags) || shouldIgnoreTags(member.jsDocTags)) continue;
      candidates.push({ filePath, identifier, workspaceName: workspace.name, member });
    }
  };

  const reportClassMembers = async (candidates: ClassMemberCandidate[]) => {
    const programs = new Map<string, { tsConfigFilePath: string; filePaths: string[] }>();
    for (const filePath of analyzedFiles) {
      if (!DEFAULT_EXTENSIONS.has(extname(filePath))) continue;
      const workspace = chief.findWorkspaceByFilePath(filePath);
      if (!workspace) continue;
      const program = programs.get(workspace.name);
      if (program) program.filePaths.push(filePath);
      else {
        const tsConfigFilePath = join(workspace.dir, options.tsConfigFile ?? 'tsconfig.json');
        programs.set(workspace.name, { tsConfigFilePath, filePaths: [filePath] });
      }
    }
    const { findUnusedClassMembers } = await import('../typescript/class-members.ts');
    const unused = await findUnusedClassMembers(candidates, programs.values(), graph);
    for (const [{ filePath, identifier, workspaceName, member }, isFixable] of unused) {
      collector.addIssue({
        type: 'classMembers',
        filePath,
        workspace: workspaceName,
        symbol: member.identifier,
        parentSymbol: identifier,
        pos: member.pos,
        line: member.line,
        col: member.col,
        fixes: isFixable ? member.fixes : [],
      });
    }
  };

  const addMemberTagHints = (members: ExportMember[], filePath: string, identifier: string) => {
    for (const member of members) {
      for (const tagName of member.jsDocTags) {
        if (options.tags[1].includes(tagName)) {
          collector.addTagHint({ type: 'tag', filePath, identifier: `${identifier}.${member.identifier}`, tagName });
        }
      }
    }
  };

  const analyzeGraph = timerify(async () => {
    const classMembers: ClassMemberCandidate[] = [];

    if (options.isReportValues || options.isReportTypes) {
      streamer.cast('Connecting the dots');

      for (const [filePath, file] of graph) {
        const exportItems = file.exports;

        if (!exportItems || exportItems.size === 0) continue;

        const workspace = chief.findWorkspaceByFilePath(filePath);

        if (workspace) {
          const { isIncludeEntryExports, ignoreExportsUsedInFile } = workspace.config;

          const isEntry = entryPaths.has(filePath);

          // Bail out when in entry file (unless `isIncludeEntryExports`)
          if (!isIncludeEntryExports && isEntry) {
            continue;
          }

          const importsForExport = file.importedBy;
          const declarationSources = isEntry ? subpathReferences.declarationSources.get(filePath) : undefined;

          for (const [identifier, exportedItem] of exportItems) {
            // Skip exports tagged @public/@beta/@alias entirely (no refs check)
            if (isAlwaysIgnored(exportedItem.jsDocTags)) continue;

            const isInternalProd = options.isProduction && exportedItem.jsDocTags.has(INTERNAL_TAG);
            const isIgnored = shouldIgnoreTags(exportedItem.jsDocTags) || isInternalProd;

            if (importsForExport) {
              const [isReferenced, reExportingEntryFile, reExportedIds] = explorer.isReferenced(filePath, identifier, {
                traverseEntries: isIncludeEntryExports,
              });

              if (isIgnored) {
                if (
                  isReferenced ||
                  isReferencedInUsedExport(exportedItem, filePath, isIncludeEntryExports, ignoreExportsUsedInFile)
                ) {
                  const memberIssues = isReferenced
                    ? getMemberIssues(exportedItem, filePath, identifier, workspace, importsForExport)
                    : undefined;

                  if (memberIssues) addMemberTagHints(memberIssues.ignoredMembers, filePath, identifier);

                  if (!memberIssues || memberIssues.unusedMembers.length === 0) {
                    for (const tagName of exportedItem.jsDocTags) {
                      if (options.tags[1].includes(tagName) || (isInternalProd && tagName === INTERNAL_TAG)) {
                        collector.addTagHint({ type: 'tag', filePath, identifier, tagName });
                      }
                    }
                  }
                }

                continue;
              }

              if (reExportingEntryFile) {
                if (!isIncludeEntryExports) {
                  continue;
                }
                // Skip exports if re-exported from entry file and tagged
                if (!isReferenced && reExportedIds) {
                  const entryExports = graph.get(reExportingEntryFile)?.exports;
                  let isTagged = false;
                  for (const id of reExportedIds) {
                    const reExportedItem = entryExports?.get(id);
                    if (
                      reExportedItem &&
                      (shouldIgnore(reExportedItem.jsDocTags) || hasTag(options.tags[1], reExportedItem.jsDocTags))
                    ) {
                      isTagged = true;
                      break;
                    }
                  }
                  if (isTagged) continue;
                }
              }

              if (isReferenced) {
                addClassMembers(exportedItem, filePath, identifier, workspace, classMembers);

                const memberIssues = getMemberIssues(exportedItem, filePath, identifier, workspace, importsForExport);

                if (memberIssues) {
                  for (const member of memberIssues.unusedMembers) {
                    collector.addIssue({
                      type: memberIssues.issueType,
                      filePath,
                      workspace: workspace.name,
                      symbol: member.identifier,
                      parentSymbol: identifier,
                      pos: member.pos,
                      line: member.line,
                      col: member.col,
                      fixes: member.fix ? [member.fix] : [],
                    });
                  }

                  addMemberTagHints(memberIssues.ignoredMembers, filePath, identifier);
                }

                // This id was imported, so we bail out early
                continue;
              }
            }

            const [hasStrictlyNsRefs, namespace] = explorer.hasStrictlyNsReferences(filePath, identifier);

            const isType =
              exportedItem.type === 'enum' || exportedItem.type === 'type' || exportedItem.type === 'interface';

            if (
              isIgnored ||
              exportedItem.hasRefsInFile ||
              exportedItem.isRegistered ||
              declarationSources?.some(
                source => explorer.isReferenced(source, identifier, { traverseEntries: true })[0]
              ) ||
              isReferencedInUsedExport(exportedItem, filePath, isIncludeEntryExports, ignoreExportsUsedInFile) ||
              (hasStrictlyNsRefs &&
                ((!options.includedIssueTypes.nsTypes && isType) || !(options.includedIssueTypes.nsExports || isType)))
            ) {
              continue;
            }

            const type = getIssueType(hasStrictlyNsRefs, isType);
            collector.addIssue({
              type,
              filePath,
              workspace: workspace.name,
              symbol: identifier,
              symbolType: exportedItem.type,
              parentSymbol: namespace,
              pos: exportedItem.pos,
              line: exportedItem.line,
              col: exportedItem.col,
              fixes: exportedItem.fixes,
            });
          }
        }
      }
    }

    for (const [filePath, file] of graph) {
      const ws = chief.findWorkspaceByFilePath(filePath);

      if (ws) {
        if (file.duplicates && options.includedIssueTypes.duplicates) {
          for (const symbols of file.duplicates) {
            if (symbols.length > 1) {
              const symbol = symbols.map(s => s.symbol).join('|');
              collector.addIssue({ type: 'duplicates', filePath, workspace: ws.name, symbol, symbols, fixes: [] });
            }
          }
        }

        if (file.imports.external) {
          for (const extImport of file.imports.external) {
            const packageName = getPackageNameFromModuleSpecifier(extImport.specifier);
            const isHandled =
              packageName &&
              deputy.maybeAddReferencedExternalDependency(ws, packageName, {
                specifier: extImport.specifier,
                isTypeOnly: extImport.isTypeOnly,
                isDevelopment:
                  options.isStrict &&
                  extImport.isTypeOnly &&
                  (extImport.filePath === undefined || isInNodeModules(extImport.filePath)),
                isResolved: extImport.filePath !== undefined,
                isCaught: !!(extImport.modifiers & IMPORT_FLAGS.CAUGHT),
              });
            if (!isHandled && !(extImport.jsDocTags?.size && shouldIgnoreTags(extImport.jsDocTags)))
              collector.addIssue({
                type: 'unlisted',
                filePath,
                workspace: ws.name,
                symbol: packageName ?? extImport.specifier,
                specifier: extImport.specifier,
                pos: extImport.pos,
                line: extImport.line,
                col: extImport.col,
                fixes: [],
              });
          }
        }

        if (file.imports.unresolved) {
          for (const unresolvedImport of file.imports.unresolved) {
            const { specifier, pos, line, col } = unresolvedImport;
            collector.addIssue({
              type: 'unresolved',
              filePath,
              workspace: ws.name,
              symbol: specifier,
              pos,
              line,
              col,
              fixes: [],
            });
          }
        }
      }
    }

    if (classMembers.length > 0) await reportClassMembers(classMembers);

    if (options.isReportCycles) {
      const cyclesConfig = chief.config.cycles;
      const unusedAllowedCyclePaths = getAllowedCyclePaths(cyclesConfig);
      const ignoredFlags = getIgnoredCycleImportFlags(cyclesConfig.dynamicImports ?? false);
      for (const cycle of timerify(explorer.findAllCycles, 'findAllCycles')(ignoredFlags)) {
        const edges = cycle.slice(0, -1).map((file, index) => {
          const node = graph.get(file);
          const edge = node && getRuntimeImport(node, cycle[index + 1], ignoredFlags);
          return edge ? { symbol: relative(options.cwd, file), ...edge } : { symbol: relative(options.cwd, file) };
        });
        const files = edges.map(edge => edge.symbol);
        if (unusedAllowedCyclePaths.size > 0 && unusedAllowedCyclePaths.delete(toCyclePathKey(files))) continue;
        let owner = 0;
        let workspace: Workspace | undefined;
        for (let i = 0; i < files.length; i++) {
          if (workspace && files[owner] < files[i]) continue;
          const ws = chief.findWorkspaceByFilePath(cycle[i]);
          if (!ws || collector.isIgnored(files[i], 'cycles')) continue;
          owner = i;
          workspace = ws;
        }
        if (!workspace) continue;
        const filePath = cycle[owner];
        const symbols = [...edges.slice(owner), ...edges.slice(0, owner)];
        const symbol = symbols.map(s => s.symbol).join(' → ');
        collector.addIssue({ type: 'cycles', filePath, workspace: workspace.name, symbol, symbols, fixes: [] });
      }
      for (const paths of unusedAllowedCyclePaths.values()) {
        for (const path of paths)
          collector.addConfigurationHint({ type: 'cycles.allow', identifier: path.join(' → ') });
      }
    }

    const isDeclarationOfReachedFile = (filePath: string) => {
      for (const [extension, declarationExtension] of declarationExtensionMap) {
        if (!filePath.endsWith(declarationExtension)) continue;
        if (principal.resolvedFiles.has(filePath.slice(0, -declarationExtension.length) + extension)) return true;
      }
      return false;
    };

    const unusedFiles = options.isReportFiles
      ? [...unreferencedFiles].filter(filePath => !analyzedFiles.has(filePath) && !isDeclarationOfReachedFile(filePath))
      : [];

    if (options.isReportFiles) collector.addFilesIssues(unusedFiles);

    collector.addFileCounts({ processed: analyzedFiles.size, unused: unusedFiles.length });

    for (const issue of subpathReferences.getIssues()) collector.addIssue(issue);

    if (options.isReportDependencies) {
      const { dependencyIssues, devDependencyIssues, optionalPeerDependencyIssues } = deputy.settleDependencyIssues();
      for (const issue of dependencyIssues) collector.addIssue(issue);
      if (!options.isProduction) for (const issue of devDependencyIssues) collector.addIssue(issue);
      for (const issue of optionalPeerDependencyIssues) collector.addIssue(issue);

      deputy.removeIgnoredIssues(collector.getIssues());

      const configurationHints = deputy.getConfigurationHints();
      for (const hint of configurationHints) collector.addConfigurationHint(hint);
    }

    const catalogIssues = await counselor.settleCatalogIssues(options);
    for (const issue of catalogIssues) collector.addIssue(issue);

    const unusedConfiguredWorkspaces = chief.getUnusedConfiguredWorkspaces();
    for (const identifier of unusedConfiguredWorkspaces) {
      collector.addConfigurationHint({ type: 'workspaces', identifier });
    }

    const unusedIgnoredWorkspaces = chief.getUnusedIgnoredWorkspaces();
    for (const identifier of unusedIgnoredWorkspaces) {
      collector.addConfigurationHint({ type: 'ignoreWorkspaces', identifier });
    }

    if (options.isReportFiles) {
      const patterns = collector.getUnusedIgnorePatterns();
      const filePaths = [graph.keys(), unreferencedFiles];
      const context = { cwd: options.cwd, filePaths };
      for (const hint of getUnusedIgnorePatternHints(patterns, context)) collector.addConfigurationHint(hint);
    }

    for (const hint of chief.getConfigurationHints()) collector.addConfigurationHint(hint);

    const hints = settleConfigurationHints(collector.getConfigurationHintCandidates(), {
      countWorkspaces: configKey => chief.countWorkspacesForConfigKey(configKey),
    });
    collector.setConfigurationHints(hints);
  }, 'analyzeGraph');

  await analyzeGraph();

  perfObserver.addMemoryMark('analyze');

  if (options.isTrace) {
    traceReporter({
      graph,
      explorer,
      options,
      workspaceFilePathFilter: chief.workspaceFilePathFilter,
      issues: collector.getIssues().issues,
    });
  }

  return analyzeGraph;
};
