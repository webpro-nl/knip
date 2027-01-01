import { readFileSync } from 'node:fs';
import type { Node } from 'typescript/ast';
import type { NodeHandle, Project } from 'typescript/sync';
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

const loadTypeScript = async () => {
  try {
    const [{ API }, { isClassElement, isClassLikeDeclaration }, { getTokenAtPosition }] = await Promise.all([
      import('typescript/sync'),
      import('typescript/ast/is'),
      import('typescript/ast'),
    ]);
    return { API, isClassElement, isClassLikeDeclaration, getTokenAtPosition };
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
  const { API, isClassElement, isClassLikeDeclaration, getTokenAtPosition } = await loadTypeScript();

  const isMemberName = (node: Node) =>
    node.parent && isClassElement(node.parent) && 'name' in node.parent && node.parent.name === node;

  const isUsage = (handle: NodeHandle) => {
    if (isInNodeModules(handle.path)) return true;
    const node = handle.resolve();
    return !node || !isMemberName(node);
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
    for (const [filePath, items] of candidatesByFile) {
      const positions = items.map(item => item.member.pos);
      for (const [index, symbol] of checker.getSymbolAtPosition(filePath, positions).entries()) {
        for (const handle of symbol?.declarations ?? []) candidatesByDeclaration.set(getKey(handle), items[index]);
      }
    }

    const isDeclaredAt = (filePath: string, pos: number) => {
      const sourceFile = program.getSourceFile(filePath);
      return !!sourceFile && isMemberName(getTokenAtPosition(sourceFile, pos));
    };

    const untypedWords = new Set<string>();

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
          const candidate = candidatesByDeclaration.get(getKey(handle));
          if (!candidate || !unused.has(candidate)) continue;
          if (candidate.filePath !== filePath || !isDeclaredAt(filePath, positions[index])) unused.delete(candidate);
        }
      }
    };

    const dropInheritedImplementations = (node: Node) => {
      if (isClassLikeDeclaration(node) && node.heritageClauses?.length === 2) {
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

    for (const filePath of programFiles) {
      const sourceText = readFileSync(filePath, 'utf8');
      dropDirectlyReferenced(filePath, sourceText);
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
        for (const { references } of languageService.getReferencedSymbolsForNode(node, item.member.pos)) {
          if (references.some(isUsage)) {
            unused.delete(item);
            break;
          }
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

  return unused;
};

export const findUnusedClassMembers = timerify(findUnused, 'findUnusedClassMembers');
