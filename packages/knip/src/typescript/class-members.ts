import { readFileSync } from 'node:fs';
import type { Node } from 'typescript/ast';
import type { NodeHandle, Project, Type } from 'typescript/sync';
import { DEFAULT_EXTENSIONS } from '../constants.ts';
import type { ClassMember, ModuleGraph } from '../types/module-graph.ts';
import { ConfigurationError } from '../util/errors.ts';
import { isFile } from '../util/fs.ts';
import { loadTSConfig } from '../util/load-tsconfig.ts';
import { dirname, extname, isInNodeModules } from '../util/path.ts';
import { timerify } from '../util/Performance.ts';

export interface ClassMemberCandidate {
  filePath: string;
  identifier: string;
  workspaceName: string;
  member: ClassMember;
}

interface ProgramInput {
  tsConfigFilePath: string;
  filePaths: string[];
}

const wordPattern = /[\p{ID_Start}$_][\p{ID_Continue}$]*/gu;

const assignmentPattern = /^\s*=(?![=>])/;

const dynamicPattern = /[\w)\]]\[[^\]'"\d]|\.\.\.|\bJSON\.stringify\b|\bObject\.\w+\(|\bfor\s*\([^)]*\sin\s/;

const objectMethods = new Set(['Object.assign', 'Object.entries', 'Object.keys', 'Object.values']);

const loadTypeScript = async () => {
  // The TypeScript API uses Node.js internals to talk to its process
  if (process.versions.bun) throw new ConfigurationError('Issue type classMembers is not supported in Bun');
  try {
    const [{ API, IndexKind }, is, { getTokenAtPosition, SyntaxKind }] = await Promise.all([
      import('typescript/sync'),
      import('typescript/ast/is'),
      import('typescript/ast'),
    ]);
    return { API, IndexKind, SyntaxKind, getTokenAtPosition, is };
  } catch {
    throw new ConfigurationError('Issue type classMembers requires typescript v7.1 or later');
  }
};

const getKey = (handle: NodeHandle) => `${handle.path}:${handle.index}`;

const addWords = (filePath: string, words: Set<string>) => {
  for (const match of readFileSync(filePath, 'utf8').matchAll(wordPattern)) words.add(match[0]);
};

const findUnused = async (
  candidates: ClassMemberCandidate[],
  programInputs: Iterable<ProgramInput>,
  graph: ModuleGraph
) => {
  const unused = new Set(candidates);
  const referenced = new Set<ClassMemberCandidate>();
  const { API, IndexKind, SyntaxKind, getTokenAtPosition, is } = await loadTypeScript();

  const isMemberName = (node: Node) =>
    node.parent && is.isClassElement(node.parent) && 'name' in node.parent && node.parent.name === node;

  /** Matches `object.name = value;` */
  const isWriteOnly = (node: Node) => {
    const access = node.parent;
    if (!access || !is.isPropertyAccessExpression(access) || access.name !== node) return false;
    const assignment = access.parent;
    return (
      is.isBinaryExpression(assignment) &&
      assignment.left === access &&
      assignment.operatorToken.kind === SyntaxKind.EqualsToken &&
      is.isExpressionStatement(assignment.parent)
    );
  };

  const isUsage = (handle: NodeHandle, isSetter: boolean) => {
    if (isInNodeModules(handle.path)) return true;
    const node = handle.resolve();
    return !node || (!isMemberName(node) && (isSetter || !isWriteOnly(node)));
  };

  const dropByWords = (words: Set<string>, isMatch: (candidate: ClassMemberCandidate) => boolean) => {
    for (const candidate of unused) {
      if (words.has(candidate.member.identifier) && isMatch(candidate)) unused.delete(candidate);
    }
  };

  const dropReferenced = ({ program, checker, languageService }: Project, programFiles: Set<string>) => {
    const candidatesByFile = new Map<string, ClassMemberCandidate[]>();
    const names = new Set<string>();
    for (const candidate of unused) {
      if (!programFiles.has(candidate.filePath)) continue;
      names.add(candidate.member.identifier);
      const items = candidatesByFile.get(candidate.filePath);
      if (items) items.push(candidate);
      else candidatesByFile.set(candidate.filePath, [candidate]);
    }
    if (names.size === 0) return;

    const candidatesByDeclaration = new Map<string, ClassMemberCandidate>();
    const setters = new Set<ClassMemberCandidate>();
    for (const [filePath, items] of candidatesByFile) {
      const positions = items.map(item => item.member.pos);
      for (const [index, symbol] of checker.getSymbolAtPosition(filePath, positions).entries()) {
        for (const handle of symbol?.declarations ?? []) {
          candidatesByDeclaration.set(getKey(handle), items[index]);
          if (handle.kind === SyntaxKind.SetAccessor) setters.add(items[index]);
        }
      }
    }

    const isCertain = (
      filePath: string,
      sourceText: string,
      pos: number,
      word: string,
      candidate: ClassMemberCandidate
    ) => {
      const isAssigned = assignmentPattern.test(sourceText.slice(pos + word.length, pos + word.length + 20));
      if (candidate.filePath !== filePath && !isAssigned) return true;
      const sourceFile = program.getSourceFile(filePath);
      if (!sourceFile) return false;
      const node = getTokenAtPosition(sourceFile, pos);
      return !isMemberName(node) && !isWriteOnly(node);
    };

    const untypedWords = new Set<string>();
    const signatures = new Map<string, Map<string, NodeHandle>>();

    const dropDirectlyReferenced = (filePath: string, sourceText: string) => {
      const positions: number[] = [];
      const words: string[] = [];
      for (const { 0: word, index } of sourceText.matchAll(wordPattern)) {
        if (index === undefined || !names.has(word)) continue;
        positions.push(index);
        words.push(word);
      }
      if (positions.length === 0) return;
      for (const [index, symbol] of checker.getSymbolAtPosition(filePath, positions).entries()) {
        if (!symbol && sourceText[positions[index] - 1] === '.') untypedWords.add(words[index]);
        for (const handle of symbol?.declarations ?? []) {
          if (handle.kind === SyntaxKind.PropertySignature || handle.kind === SyntaxKind.MethodSignature) {
            const items = signatures.get(words[index]) ?? new Map<string, NodeHandle>();
            signatures.set(words[index], items.set(getKey(handle), handle));
          }
          const candidate = candidatesByDeclaration.get(getKey(handle));
          if (!candidate || !unused.has(candidate)) continue;
          if (isCertain(filePath, sourceText, positions[index], words[index], candidate)) unused.delete(candidate);
        }
      }
    };

    const dropInheritedImplementations = (node: Node) => {
      if (is.isClassLikeDeclaration(node) && node.heritageClauses?.length === 2) {
        const classType = checker.getTypeAtLocation(node);
        for (const type of node.heritageClauses[1].types) {
          const contract = checker.getTypeAtLocation(type);
          for (const { name } of contract ? checker.getPropertiesOfType(contract) : []) {
            if (!classType || !names.has(name)) continue;
            for (const handle of checker.getPropertyOfType(classType, name)?.declarations ?? []) {
              const candidate = candidatesByDeclaration.get(getKey(handle));
              if (candidate) unused.delete(candidate);
            }
          }
        }
      }
      node.forEachChild(dropInheritedImplementations);
    };

    /** Without `implements`, an instance may still be passed as `{ name: string }`. */
    const isStructurallyUsed = (member: Node, name: string) => {
      const items = signatures.get(name);
      if (!items || !member.parent) return false;
      const classType = checker.getTypeAtLocation(member.parent);
      for (const handle of items.values()) {
        const contract = handle.resolve()?.parent;
        if (contract && checker.isTypeAssignableTo(classType, checker.getTypeAtLocation(contract))) return true;
      }
      return false;
    };

    const seenTypes = new Set<string>();

    /** Drop properties of a type of which the values are read without naming them. */
    const dropProperties = (type: Type | undefined, isDeep: boolean, isMethods: boolean) => {
      if (!type) return;
      const id = `${type.id}:${isDeep}:${isMethods}`;
      if (seenTypes.has(id)) return;
      seenTypes.add(id);
      if (type.isUnionType() || type.isIntersectionType()) {
        for (const item of type.getTypes()) dropProperties(item, isDeep, isMethods);
        return;
      }
      if (checker.isArrayLikeType(type)) {
        if (isDeep) dropProperties(checker.getIndexTypeOfType(type, IndexKind.Number), isDeep, isMethods);
        return;
      }
      for (const symbol of checker.getPropertiesOfType(checker.getApparentType(type))) {
        const handles = symbol.declarations ?? [];
        if (!handles.some((handle: NodeHandle) => !isInNodeModules(handle.path) && !handle.path.startsWith('bundled:')))
          continue;
        for (const handle of handles) {
          const candidate = candidatesByDeclaration.get(getKey(handle));
          if (!candidate || !unused.has(candidate)) continue;
          if (isMethods || handle.kind !== SyntaxKind.MethodDeclaration) unused.delete(candidate);
        }
        if (isDeep) dropProperties(checker.getTypeOfSymbol(symbol), isDeep, isMethods);
      }
    };

    const dropDynamicallyReferenced = (node: Node) => {
      if (is.isElementAccessExpression(node)) {
        const key = node.argumentExpression;
        if (!is.isStringLiteral(key) && !is.isNoSubstitutionTemplateLiteral(key) && !is.isNumericLiteral(key)) {
          dropProperties(checker.getTypeAtLocation(node.expression), false, true);
        }
      } else if (is.isForInStatement(node) || is.isSpreadAssignment(node)) {
        dropProperties(checker.getTypeAtLocation(node.expression), false, false);
      } else if (is.isCallExpression(node) && is.isPropertyAccessExpression(node.expression)) {
        const callee = node.expression.getText();
        if (callee === 'JSON.stringify' || objectMethods.has(callee)) {
          for (const arg of node.arguments) {
            dropProperties(checker.getTypeAtLocation(arg), callee === 'JSON.stringify', false);
          }
        }
      }
      node.forEachChild(dropDynamicallyReferenced);
    };

    for (const filePath of programFiles) {
      const sourceText = readFileSync(filePath, 'utf8');
      dropDirectlyReferenced(filePath, sourceText);
      if (dynamicPattern.test(sourceText)) {
        const sourceFile = program.getSourceFile(filePath);
        if (sourceFile) dropDynamicallyReferenced(sourceFile);
      }
      if (sourceText.includes('extends') && sourceText.includes('implements')) {
        const sourceFile = program.getSourceFile(filePath);
        if (sourceFile) dropInheritedImplementations(sourceFile);
      }
    }

    dropByWords(untypedWords, candidate => programFiles.has(candidate.filePath));

    for (const [filePath, items] of candidatesByFile) {
      const sourceFile = program.getSourceFile(filePath);
      if (!sourceFile) continue;
      for (const item of items) {
        if (!unused.has(item)) continue;
        const node = getTokenAtPosition(sourceFile, item.member.pos);
        if (node.parent && isStructurallyUsed(node.parent, item.member.identifier)) {
          unused.delete(item);
          continue;
        }
        const isOwnDeclaration = (handle: NodeHandle) => {
          const pos = handle.resolve()?.end ?? -1;
          return handle.path === sourceFile.path && item.member.fixes.some(fix => fix[0] < pos && pos < fix[1]);
        };
        const isSetter = setters.has(item);
        for (const { references } of languageService.getReferencedSymbolsForNode(node, item.member.pos)) {
          if (references.some((handle: NodeHandle) => isUsage(handle, isSetter))) {
            unused.delete(item);
            break;
          }
          // Overrides and assignments would break if the member is removed
          if (!references.every(isOwnDeclaration)) referenced.add(item);
        }
      }
    }
  };

  const hasImportOutside = (filePath: string, programFiles: Set<string>) => {
    for (const id of graph.get(filePath)?.internalImportCache?.keys() ?? []) {
      if (DEFAULT_EXTENSIONS.has(extname(id)) && !programFiles.has(id)) return true;
    }
    return false;
  };

  const foreignWords = new Set<string>();
  for (const filePath of graph.keys()) {
    if (!DEFAULT_EXTENSIONS.has(extname(filePath)) && isFile(filePath)) addWords(filePath, foreignWords);
  }
  dropByWords(foreignWords, () => true);

  for (const { tsConfigFilePath, filePaths } of programInputs) {
    const api = new API({ cwd: dirname(tsConfigFilePath) });
    try {
      const options = isFile(tsConfigFilePath) ? api.parseConfigFile(tsConfigFilePath).options : {};
      const { paths } = await loadTSConfig(tsConfigFilePath);
      const program = api.createProgram(filePaths, {
        ...options,
        paths,
        allowJs: true,
        noEmit: true,
        skipLibCheck: true,
      });
      const programFiles = new Set<string>();
      for (const filePath of program.getSourceFileNames()) if (graph.has(filePath)) programFiles.add(filePath);

      dropReferenced(program.getProject(), programFiles);

      if (filePaths.some(filePath => hasImportOutside(filePath, programFiles))) {
        const words = new Set<string>();
        for (const filePath of filePaths) addWords(filePath, words);
        dropByWords(words, candidate => !programFiles.has(candidate.filePath));
      }
    } finally {
      api.close();
    }
  }

  return Array.from(unused, candidate => [candidate, !referenced.has(candidate)] as const);
};

export const findUnusedClassMembers = timerify(findUnused, 'findUnusedClassMembers');
