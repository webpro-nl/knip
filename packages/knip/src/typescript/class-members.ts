import { readFileSync } from 'node:fs';
import type { Node } from 'typescript/ast';
import type { NodeHandle, Project, Type } from 'typescript/async';
import { fencedCodeBlockMatcher, frontmatterMatcher, inlineCodeMatcher } from '../compilers/compilers.ts';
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

// Mostly prose or styles, can only use members if it imports code
const textPattern = /\.(mdx?|css|scss|sass|less|styl|stylus)$/;

const assignmentPattern = /^\s*=(?![=>])/;

const dynamicPattern = /[\w)\]]\[[^\]'"\d]|\.\.\.|\bJSON\.stringify\b|\bObject\.\w+\(|\bfor\s*\([^)]*\sin\s/;

const objectMethods = new Set(['Object.assign', 'Object.entries', 'Object.keys', 'Object.values']);

const loadTypeScript = async () => {
  try {
    const [{ API, IndexKind }, is, { getTokenAtPosition, SyntaxKind }] = await Promise.all([
      import('typescript/async'),
      import('typescript/ast/is'),
      import('typescript/ast'),
    ]);
    return { API, IndexKind, SyntaxKind, getTokenAtPosition, is };
  } catch {
    throw new ConfigurationError('Issue type classMembers requires typescript v7.1 or later');
  }
};

const getNodes = (root: Node) => {
  const nodes: Node[] = [];
  const visit = (node: Node) => {
    nodes.push(node);
    node.forEachChild(visit);
  };
  visit(root);
  return nodes;
};

const someAsync = async (handles: readonly NodeHandle[], predicate: (handle: NodeHandle) => Promise<boolean>) => {
  for (const handle of handles) if (await predicate(handle)) return true;
  return false;
};

const getKey = (handle: NodeHandle) => `${handle.path}:${handle.index}`;

/** Keep `{expressions}` and import/export statements, drop prose and code examples. */
const getMarkdownCode = (sourceText: string) => {
  const text = sourceText
    .replace(frontmatterMatcher, '')
    .replace(fencedCodeBlockMatcher, '')
    .replace(inlineCodeMatcher, '');
  let code = '';
  let depth = 0;
  for (const block of text.split(/\n\s*\n/)) {
    const isStatement = /^\s*(import|export)\b/.test(block);
    for (const char of block) {
      if (char === '{') depth++;
      code += isStatement || depth > 0 ? char : ' ';
      if (char === '}' && depth > 0) depth--;
    }
    code += '\n';
  }
  return code;
};

const addWords = (filePath: string, words: Set<string>) => {
  const sourceText = readFileSync(filePath, 'utf8');
  const code = /\.mdx?$/.test(filePath) ? getMarkdownCode(sourceText) : sourceText;
  for (const match of code.matchAll(wordPattern)) words.add(match[0]);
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

  const isUsage = async (handle: NodeHandle, isSetter: boolean) => {
    if (isInNodeModules(handle.path)) return true;
    const node = await handle.resolve();
    return !node || (!isMemberName(node) && (isSetter || !isWriteOnly(node)));
  };

  const dropByWords = (words: Set<string>, isMatch: (candidate: ClassMemberCandidate) => boolean) => {
    for (const candidate of unused) {
      if (words.has(candidate.member.identifier) && isMatch(candidate)) unused.delete(candidate);
    }
  };

  const dropReferenced = async ({ program, checker, languageService }: Project, programFiles: Set<string>) => {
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
      for (const [index, symbol] of (await checker.getSymbolAtPosition(filePath, positions)).entries()) {
        for (const handle of symbol?.declarations ?? []) {
          candidatesByDeclaration.set(getKey(handle), items[index]);
          if (handle.kind === SyntaxKind.SetAccessor) setters.add(items[index]);
        }
      }
    }

    const isCertain = async (
      filePath: string,
      sourceText: string,
      pos: number,
      word: string,
      candidate: ClassMemberCandidate
    ) => {
      const isAssigned = assignmentPattern.test(sourceText.slice(pos + word.length, pos + word.length + 20));
      if (candidate.filePath !== filePath && !isAssigned) return true;
      const sourceFile = await program.getSourceFile(filePath);
      if (!sourceFile) return false;
      const node = getTokenAtPosition(sourceFile, pos);
      return !isMemberName(node) && !isWriteOnly(node);
    };

    const untypedWords = new Set<string>();
    const signatures = new Map<string, Map<string, NodeHandle>>();

    const dropDirectlyReferenced = async (filePath: string, sourceText: string) => {
      const positions: number[] = [];
      const words: string[] = [];
      for (const { 0: word, index } of sourceText.matchAll(wordPattern)) {
        if (index === undefined || !names.has(word)) continue;
        positions.push(index);
        words.push(word);
      }
      if (positions.length === 0) return;
      for (const [index, symbol] of (await checker.getSymbolAtPosition(filePath, positions)).entries()) {
        if (!symbol && sourceText[positions[index] - 1] === '.') untypedWords.add(words[index]);
        for (const handle of symbol?.declarations ?? []) {
          if (handle.kind === SyntaxKind.PropertySignature || handle.kind === SyntaxKind.MethodSignature) {
            const items = signatures.get(words[index]) ?? new Map<string, NodeHandle>();
            signatures.set(words[index], items.set(getKey(handle), handle));
          }
          const candidate = candidatesByDeclaration.get(getKey(handle));
          if (!candidate || !unused.has(candidate)) continue;
          if (await isCertain(filePath, sourceText, positions[index], words[index], candidate))
            unused.delete(candidate);
        }
      }
    };

    const dropInheritedImplementations = async (node: Node) => {
      if (is.isClassLikeDeclaration(node) && node.heritageClauses?.length === 2) {
        const classType = await checker.getTypeAtLocation(node);
        for (const type of node.heritageClauses[1].types) {
          const contract = await checker.getTypeAtLocation(type);
          for (const { name } of contract ? await checker.getPropertiesOfType(contract) : []) {
            if (!classType || !names.has(name)) continue;
            for (const handle of (await checker.getPropertyOfType(classType, name))?.declarations ?? []) {
              const candidate = candidatesByDeclaration.get(getKey(handle));
              if (candidate) unused.delete(candidate);
            }
          }
        }
      }
    };

    /** Without `implements`, an instance may still be passed as `{ name: string }`. */
    const isStructurallyUsed = async (member: Node, name: string) => {
      const items = signatures.get(name);
      if (!items || !member.parent) return false;
      const classType = await checker.getTypeAtLocation(member.parent);
      for (const handle of items.values()) {
        const contract = (await handle.resolve())?.parent;
        if (contract && (await checker.isTypeAssignableTo(classType, await checker.getTypeAtLocation(contract))))
          return true;
      }
      return false;
    };

    const seenTypes = new Set<string>();

    /** Drop properties of a type of which the values are read without naming them. */
    const dropProperties = async (type: Type | undefined, isDeep: boolean, isMethods: boolean) => {
      if (!type) return;
      const id = `${type.id}:${isDeep}:${isMethods}`;
      if (seenTypes.has(id)) return;
      seenTypes.add(id);
      if (type.isUnionType() || type.isIntersectionType()) {
        for (const item of await type.getTypes()) await dropProperties(item, isDeep, isMethods);
        return;
      }
      if (await checker.isArrayLikeType(type)) {
        if (isDeep) await dropProperties(await checker.getIndexTypeOfType(type, IndexKind.Number), isDeep, isMethods);
        return;
      }
      for (const symbol of await checker.getPropertiesOfType(await checker.getApparentType(type))) {
        const handles = symbol.declarations ?? [];
        if (!handles.some((handle: NodeHandle) => !isInNodeModules(handle.path) && !handle.path.startsWith('bundled:')))
          continue;
        for (const handle of handles) {
          const candidate = candidatesByDeclaration.get(getKey(handle));
          if (!candidate || !unused.has(candidate)) continue;
          if (isMethods || handle.kind !== SyntaxKind.MethodDeclaration) unused.delete(candidate);
        }
        if (isDeep) await dropProperties(await checker.getTypeOfSymbol(symbol), isDeep, isMethods);
      }
    };

    const dropDynamicallyReferenced = async (node: Node) => {
      if (is.isElementAccessExpression(node)) {
        const key = node.argumentExpression;
        if (!is.isStringLiteral(key) && !is.isNoSubstitutionTemplateLiteral(key) && !is.isNumericLiteral(key)) {
          await dropProperties(await checker.getTypeAtLocation(node.expression), false, true);
        }
      } else if (is.isForInStatement(node) || is.isSpreadAssignment(node)) {
        await dropProperties(await checker.getTypeAtLocation(node.expression), false, false);
      } else if (is.isCallExpression(node) && is.isPropertyAccessExpression(node.expression)) {
        const callee = node.expression.getText();
        if (callee === 'JSON.stringify' || objectMethods.has(callee)) {
          for (const arg of node.arguments) {
            await dropProperties(await checker.getTypeAtLocation(arg), callee === 'JSON.stringify', false);
          }
        }
      }
    };

    for (const filePath of programFiles) {
      const sourceText = readFileSync(filePath, 'utf8');
      await dropDirectlyReferenced(filePath, sourceText);
      if (dynamicPattern.test(sourceText)) {
        const sourceFile = await program.getSourceFile(filePath);
        if (sourceFile) for (const node of getNodes(sourceFile)) await dropDynamicallyReferenced(node);
      }
      if (sourceText.includes('extends') && sourceText.includes('implements')) {
        const sourceFile = await program.getSourceFile(filePath);
        if (sourceFile) for (const node of getNodes(sourceFile)) await dropInheritedImplementations(node);
      }
    }

    dropByWords(untypedWords, candidate => programFiles.has(candidate.filePath));

    for (const [filePath, items] of candidatesByFile) {
      const sourceFile = await program.getSourceFile(filePath);
      if (!sourceFile) continue;
      for (const item of items) {
        if (!unused.has(item)) continue;
        const node = getTokenAtPosition(sourceFile, item.member.pos);
        if (node.parent && (await isStructurallyUsed(node.parent, item.member.identifier))) {
          unused.delete(item);
          continue;
        }
        const isOwnDeclaration = async (handle: NodeHandle) => {
          const pos = (await handle.resolve())?.end ?? -1;
          return handle.path === sourceFile.path && item.member.fixes.some(fix => fix[0] < pos && pos < fix[1]);
        };
        const isSetter = setters.has(item);
        for (const { references } of await languageService.getReferencedSymbolsForNode(node, item.member.pos)) {
          if (await someAsync(references, handle => isUsage(handle, isSetter))) {
            unused.delete(item);
            break;
          }
          // Overrides and assignments would break if the member is removed
          if (await someAsync(references, async handle => !(await isOwnDeclaration(handle)))) referenced.add(item);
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

  const isImportCode = (filePath: string) => {
    for (const id of graph.get(filePath)?.internalImportCache?.keys() ?? []) {
      if (DEFAULT_EXTENSIONS.has(extname(id))) return true;
    }
    return false;
  };

  const foreignWords = new Set<string>();
  for (const filePath of graph.keys()) {
    if (DEFAULT_EXTENSIONS.has(extname(filePath)) || !isFile(filePath)) continue;
    if (!textPattern.test(filePath) || isImportCode(filePath)) addWords(filePath, foreignWords);
  }
  dropByWords(foreignWords, () => true);

  for (const { tsConfigFilePath, filePaths } of programInputs) {
    const api = new API({ cwd: dirname(tsConfigFilePath) });
    try {
      const options = isFile(tsConfigFilePath) ? (await api.parseConfigFile(tsConfigFilePath)).options : {};
      const { paths } = await loadTSConfig(tsConfigFilePath);
      const program = await api.createProgram(filePaths, {
        ...options,
        paths,
        allowJs: true,
        noEmit: true,
        skipLibCheck: true,
      });
      const programFiles = new Set<string>();
      for (const filePath of await program.getSourceFileNames()) if (graph.has(filePath)) programFiles.add(filePath);

      await dropReferenced(program.getProject(), programFiles);

      if (filePaths.some(filePath => hasImportOutside(filePath, programFiles))) {
        const words = new Set<string>();
        for (const filePath of filePaths) addWords(filePath, words);
        dropByWords(words, candidate => !programFiles.has(candidate.filePath));
      }
    } finally {
      await api.close();
    }
  }

  return Array.from(unused, candidate => [candidate, !referenced.has(candidate)] as const);
};

export const findUnusedClassMembers = timerify(findUnused, 'findUnusedClassMembers');
